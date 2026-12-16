import "server-only";
import { cycleKey, isCycleDue, nextRunDate, zonedParts } from "@/lib/core/cycle";
import { dayLabel, splitUpcomingEmail } from "./email-templates";
import { env } from "./env";
import { log, errMsg } from "./logger";
import { notify } from "./notify";
import { MAX_ATTEMPTS, reconcile, retryTransfer, runSplit } from "./splits";
import { db, must } from "./supabase";
import type { Profile, Transfer } from "./types";

/**
 * Called every 15 min (GitHub Actions) and daily (Vercel cron). Every step is idempotent, so overlapping
 * or repeated ticks are harmless: cycle runs are keyed `cycle:<user>:<YYYY-MM>`.
 */
export async function tick(now = new Date()) {
  const out = { cycleRuns: 0, released: 0, retried: 0, reminders: 0, reconcile: { checked: 0, fixed: 0, issues: 0 } };

  // 1. fixed-day pay cycles (with catch-up if a day was missed)
  const fixed = must(await db().from("profiles").select("*").eq("pay_cycle_mode", "fixed_day").eq("kyc_status", "approved"), "fixed users") as Profile[];
  for (const p of fixed) {
    try {
      if (isCycleDue(now, p.timezone, p.payday_day)) {
        const r = await runSplit(p.id, "cycle", `cycle:${p.id}:${cycleKey(now, p.timezone)}`);
        if (r.status !== "duplicate" && r.status !== "nothing_to_split") out.cycleRuns++;
      } else if (zonedParts(now, p.timezone).day === p.payday_day - 1) {
        const key = `upcoming:${cycleKey(now, p.timezone)}`;
        const { data: seen } = await db().from("notifications").select("id").eq("user_id", p.id).eq("type", "split_upcoming").gte("created_at", new Date(now.getTime() - 36e5 * 30).toISOString()).limit(1);
        if (!seen?.length) {
          const runDate = nextRunDate(now, p.timezone, p.payday_day);
          await notify(p.id, "split_upcoming", "Split scheduled for tomorrow", `Your pay-cycle split runs on ${runDate.toDateString()}.`, { mail: splitUpcomingEmail(env.appUrl, { date: dayLabel(runDate, p.timezone) }) });
          out.reminders++;
          log.info("scheduler.reminder", { key });
        }
      }
    } catch (e) { log.error("scheduler.cycle_failed", { user: p.id, error: errMsg(e) }); }
  }

  // 2. each-payin users whose pay-ins were held (e.g. waiting on KYC) and are now verified
  const { data: heldRows } = await db().from("pay_ins").select("user_id").eq("status", "held").limit(500);
  const heldUsers = [...new Set((heldRows ?? []).map((r) => r.user_id as string))];
  for (const uid of heldUsers) {
    const { data: p } = await db().from("profiles").select("kyc_status, pay_cycle_mode").eq("id", uid).single();
    if (p?.kyc_status !== "approved" || p.pay_cycle_mode !== "each_payin") continue;
    const { data: first } = await db().from("pay_ins").select("id").eq("user_id", uid).eq("status", "held").order("received_at").limit(1);
    if (first?.[0]) { const r = await runSplit(uid, "payin", `payin:${first[0].id}`); if (r.runId) out.released++; }
  }

  // 3. automatic retries with backoff (attempt n waits n*10 minutes)
  const failed = must(await db().from("transfers").select("*").eq("status", "failed").eq("dest_type", "beneficiary").lt("attempts", MAX_ATTEMPTS).limit(50), "failed") as Transfer[];
  for (const t of failed) {
    if (Date.now() - new Date(t.updated_at).getTime() < t.attempts * 10 * 60_000) continue;
    const r = await retryTransfer(t.id);
    if (r.ok) out.retried++;
  }

  // 4. reconciliation
  out.reconcile = await reconcile();
  log.info("scheduler.tick", out);
  return out;
}
