import "server-only";
import { formatMoney } from "@/lib/core/money";
import { planSplit } from "@/lib/core/split-engine";
import { paymentsFor } from "@/lib/providers/payments";
import type { TransferResult } from "@/lib/providers/payments/types";
import { audit } from "./audit";
import { balance, ensureLedgerAccounts, externalAccount, move } from "./ledger";
import { errMsg, log } from "./logger";
import { disbursementReceiptEmail, insufficientFundsEmail, kycRequiredEmail, moneyLabel, plainAmount, receiptDate, splitPartialEmail, transferFailedEmail, transferNotSentEmail, transferReversedEmail } from "./email-templates";
import { env } from "./env";
import { notify } from "./notify";
import { db, isUniqueViolation, must } from "./supabase";
import type { Beneficiary, PayIn, Profile, SplitRule, Transfer, Wallet } from "./types";

/** Daily outbound limit to beneficiaries by KYC tier (minor units). Tier 0 cannot disburse at all. */
export const TIER_DAILY_LIMIT: Record<number, number> = { 0: 0, 1: 50_000_000, 2: 500_000_000 };
export const MAX_ATTEMPTS = 4;

export type RunTrigger = "payin" | "cycle" | "manual";
export interface RunOutcome { status: "blocked_kyc" | "nothing_to_split" | "duplicate" | "completed" | "partial" | "failed" | "insufficient_funds"; runId?: string; message: string }

/**
 * Split the user's held pay-ins. Safe under retries and concurrency:
 *  - run_key is unique → the same pay-in / cycle / manual request can never produce two runs;
 *  - pay-ins are claimed with a conditional update (held → splitting), so two runs cannot both take one;
 *  - each transfer row is unique per (run, rule) and every ledger post is keyed.
 */
export async function runSplit(userId: string, trigger: RunTrigger, runKey: string): Promise<RunOutcome> {
  const profile = must(await db().from("profiles").select("*").eq("id", userId).single(), "profile") as Profile;
  if (profile.kyc_status !== "approved") {
    await notify(userId, "kyc_required", "Verify your identity to release your split",
      "Income was received, but splits are held until your KYC is approved.", { mail: kycRequiredEmail(env.appUrl) });
    return { status: "blocked_kyc", message: "Complete KYC to run splits. Your income is held safely in your salary account." };
  }

  const held = must(await db().from("pay_ins").select("*").eq("user_id", userId).eq("status", "held"), "held pay-ins") as PayIn[];
  if (!held.length) return { status: "nothing_to_split", message: "There is no new income to split." };

  // 1. create the run (unique key)
  const ins = await db().from("split_runs").insert({ user_id: userId, run_key: runKey, trigger, base_minor: 0 }).select("id").single();
  if (ins.error) {
    if (isUniqueViolation(ins.error)) return { status: "duplicate", message: "This split already ran." };
    throw new Error(ins.error.message);
  }
  const runId = ins.data.id as string;

  // 2. claim pay-ins
  const claimed = must(await db().from("pay_ins").update({ status: "splitting", split_run_id: runId })
    .in("id", held.map((p) => p.id)).eq("status", "held").select("*"), "claim") as PayIn[];
  const { collection, transit } = await ensureLedgerAccounts(userId, profile.currency);
  const available = await balance(collection);
  const income = claimed.reduce((s, p) => s + Number(p.amount_minor), 0);
  const base = Math.min(income, Math.max(0, available));

  // 3. plan
  const rules = must(await db().from("split_rules").select("*").eq("user_id", userId).eq("active", true), "rules") as SplitRule[];
  const plan = planSplit(base, rules.map((r) => ({ id: r.id, name: r.name, priority: r.priority, method: r.method, value: Number(r.value), createdAt: r.created_at })));
  const [{ data: wallets }, { data: bens }] = await Promise.all([
    db().from("wallets").select("*").eq("user_id", userId),
    db().from("beneficiaries").select("*").eq("user_id", userId),
  ]);
  const wById = new Map((wallets as Wallet[]).map((w) => [w.id, w]));
  const bById = new Map((bens as Beneficiary[]).map((b) => [b.id, b]));
  const ruleById = new Map(rules.map((r) => [r.id, r]));
  let outboundToday = await outboundSince(userId, startOfDay());

  // 4. execute each allocation independently: one failure never blocks the others
  const results: { name: string; dest: string; priority: number; requested: number; available: number; amount: number; status: string; reason?: string }[] = [];
  for (const a of plan.allocations) {
    const rule = ruleById.get(a.ruleId)!;
    const w = rule.wallet_id ? wById.get(rule.wallet_id) : undefined;
    const b = rule.beneficiary_id ? bById.get(rule.beneficiary_id) : undefined;
    const dest = w ? `${w.name} Wallet` : `Transfer to ${b?.name ?? "beneficiary"}`;
    if (a.amountMinor <= 0) {
      results.push({
        name: a.name,
        dest,
        priority: rule.priority,
        requested: a.requestedMinor,
        available: a.availableMinor,
        amount: 0,
        status: "skipped_insufficient",
        reason: "Skipped — Insufficient Funds",
      });
      continue;
    }
    const base_ref = `PS${runId.replace(/-/g, "").slice(0, 10)}${rule.id.replace(/-/g, "").slice(0, 6)}`.toUpperCase();
    const tIns = await db().from("transfers").insert({
      user_id: userId, run_id: runId, rule_id: rule.id, rule_name: rule.name, dest_type: rule.dest_type,
      wallet_id: rule.wallet_id, beneficiary_id: rule.beneficiary_id,
      dest_label: dest,
      category: w?.category ?? b?.category ?? "Transfer", amount_minor: a.amountMinor, reference: `${base_ref}-1`,
      status: "pending", attempts: 1,
    }).select("*").single();
    if (tIns.error) { log.error("split.transfer_insert_failed", { runId, error: tIns.error.message }); results.push({ name: a.name, dest, priority: rule.priority, requested: a.requestedMinor, available: a.availableMinor, amount: a.amountMinor, status: "failed" }); continue; }
    const t = tIns.data as Transfer;
    await db().from("transfer_attempts").insert({ reference: t.reference, transfer_id: t.id, attempt: 1 });

    if (rule.dest_type === "wallet" && w) {
      await move(`xfer:${t.id}:settle`, "wallet_allocation", `${rule.name} → ${w.name}`, collection, w.ledger_account_id, a.amountMinor, { transfer_id: t.id, run_id: runId });
      await db().from("transfers").update({ status: "success", updated_at: new Date().toISOString() }).eq("id", t.id);
      await sendReceipt(t, profile.currency, profile.timezone);
      results.push({ name: a.name, dest, priority: rule.priority, requested: a.requestedMinor, available: a.availableMinor, amount: a.amountMinor, status: "success" });
      continue;
    }
    if (!b || b.archived) {
      await markFailed(t, "Beneficiary no longer available");
      results.push({ name: a.name, dest, priority: rule.priority, requested: a.requestedMinor, available: a.availableMinor, amount: a.amountMinor, status: "failed", reason: "Beneficiary no longer available" });
      continue;
    }
    const limit = TIER_DAILY_LIMIT[profile.tier] ?? 0;
    if (outboundToday + a.amountMinor > limit) {
      await markFailed(t, `Daily transfer limit for tier ${profile.tier} reached`);
      results.push({ name: a.name, dest, priority: rule.priority, requested: a.requestedMinor, available: a.availableMinor, amount: a.amountMinor, status: "failed", reason: `Daily transfer limit for tier ${profile.tier} reached` });
      continue;
    }
    outboundToday += a.amountMinor;
    const status = await dispatch(profile, t, b, collection, transit, 1);
    results.push({ name: a.name, dest, priority: rule.priority, requested: a.requestedMinor, available: a.availableMinor, amount: a.amountMinor, status });
  }

  // 5. close the run
  await db().from("pay_ins").update({ status: "split" }).eq("split_run_id", runId);
  const failed = results.filter((r) => r.status === "failed").length;
  const succeeded = results.filter((r) => r.status === "success" || r.status === "pending").length;
  const skipped = results.filter((r) => r.status === "skipped_insufficient").length;
  const status: RunOutcome["status"] =
    succeeded === 0 && skipped > 0 && failed === 0 ? "insufficient_funds"
      : succeeded === 0 && (failed > 0 || skipped > 0) ? "failed"
        : failed > 0 || skipped > 0 ? "partial"
          : "completed";
  await db().from("split_runs").update({
    base_minor: base, status, finished_at: new Date().toISOString(),
    summary: { income, available, allocated: plan.allocatedMinor, remainder: plan.remainderMinor, results },
  }).eq("id", runId);
  await audit(userId, "split.run", "split_run", runId, { trigger, status, base });

  const ccy = profile.currency;
  if (plan.insufficient) {
    const needed = plan.allocations.reduce((n, a) => n + a.requestedMinor, 0);
    await notify(userId, "insufficient_funds", "Not enough funds for all rules",
      `Only ${formatMoney(base, ccy)} was available. Lower-priority rules were reduced or skipped.`,
      { mail: insufficientFundsEmail(env.appUrl, { available: moneyLabel(base, ccy), needed: moneyLabel(needed, ccy), shortfall: moneyLabel(Math.max(0, needed - base), ccy) }) });
  } else if (failed) {
    // Figma "Split ran with some failures" is for a mixed outcome: at least one Sent and one Failed
    const settled = results.filter((r) => r.amount > 0 && (r.status === "success" || r.status === "failed"));
    const mixed = settled.some((r) => r.status === "success") && settled.some((r) => r.status === "failed");
    const outcomeRows = settled.map((r) => ({ destination: r.name, amount: moneyLabel(r.amount, ccy), status: r.status === "success" ? { label: "Sent", tone: "green" as const } : { label: "Failed", tone: "red" as const } }));
    await notify(userId, "split_partial", "Split ran with some failures", `${failed} transfer(s) failed and will be retried automatically.`,
      mixed ? { mail: splitPartialEmail(env.appUrl, { rows: outcomeRows }) } : {});
  } else {
    // each successful transfer gets its own Figma receipt email, so the run summary stays in-app
    await notify(userId, "split_completed", "Split completed", `${formatMoney(plan.allocatedMinor, profile.currency)} split across ${results.length} rule(s).`, { email: false });
  }
  return { status, runId, message: `Split ${status.replace("_", " ")}.` };
}

/** Hold funds in transit, call the provider, settle or release based on the answer. Returns the transfer status. */
async function dispatch(profile: Profile, t: Transfer, b: Beneficiary, collection: string, transit: string, attempt: number): Promise<Transfer["status"]> {
  await move(`xfer:${t.id}:hold:${attempt}`, "transfer_hold", `Hold for ${t.dest_label}`, collection, transit, Number(t.amount_minor), { transfer_id: t.id });
  let r: TransferResult;
  try {
    r = await paymentsFor(profile.country).transfer({
      reference: t.reference, amountMinor: Number(t.amount_minor), currency: profile.currency,
      narration: b.narration || `PaySplit ${t.rule_name}`, destination: { bankCode: b.bank_code, accountNumber: b.account_number, accountName: b.account_name },
    });
  } catch (e) {
    r = { status: "failed", error: errMsg(e) };
  }
  if (r.providerRef || (r.status === "pending" && r.error))
    await db().from("transfers").update({ ...(r.providerRef ? { provider_ref: r.providerRef } : {}), ...(r.status === "pending" && r.error ? { last_error: r.error } : {}) }).eq("id", t.id);
  return applyTransferStatus(t.reference, r.status, r.error);
}

/**
 * Single place that moves a transfer to a terminal state (called after dispatch, by webhooks and by reconciliation).
 * Conditional updates make it idempotent: the second caller finds the status already changed and does nothing.
 */
export async function applyTransferStatus(reference: string, status: "pending" | "success" | "failed" | "reversed", error?: string): Promise<Transfer["status"]> {
  const att = must(await db().from("transfer_attempts").select("transfer_id, attempt").eq("reference", reference).maybeSingle(), "attempt") as { transfer_id: string; attempt: number } | null;
  if (!att) { log.warn("transfer.unknown_reference", { reference }); return "failed"; }
  const t = must(await db().from("transfers").select("*").eq("id", att.transfer_id).single(), "transfer") as Transfer;
  const { data: prof } = await db().from("profiles").select("currency, timezone").eq("id", t.user_id).single();
  const ccy = prof?.currency ?? "NGN";
  const { collection, transit } = await ensureLedgerAccounts(t.user_id, ccy);
  const ext = await externalAccount(ccy);
  const now = new Date().toISOString();

  if (status === "pending") {
    await db().from("transfers").update({ status: "pending", updated_at: now }).eq("id", t.id).eq("status", "retrying");
    return "pending";
  }
  if (t.reference !== reference) {
    // a late answer for an older attempt: the current attempt owns the money now
    await db().from("reconciliation_issues").insert({ transfer_id: t.id, kind: "stale_attempt_event", detail: { reference, status } });
    return t.status;
  }
  if (status === "success") {
    const upd = must(await db().from("transfers").update({ status: "success", last_error: null, updated_at: now }).eq("id", t.id).in("status", ["pending", "retrying"]).select("id"), "settle") as unknown[];
    if (upd.length) {
      await move(`xfer:${t.id}:settle`, "transfer_settled", `Paid ${t.dest_label}`, transit, ext, Number(t.amount_minor), { transfer_id: t.id });
      await audit(t.user_id, "transfer.success", "transfer", t.id, { amount: t.amount_minor });
      await sendReceipt(t, ccy, prof?.timezone);
    }
    return "success";
  }
  if (status === "reversed") {
    const upd = must(await db().from("transfers").update({ status: "failed", last_error: "Reversed by bank", updated_at: now }).eq("id", t.id).eq("status", "success").select("id"), "reverse") as unknown[];
    if (upd.length) {
      await move(`xfer:${t.id}:reversal`, "transfer_reversed", `Reversal from ${t.dest_label}`, ext, collection, Number(t.amount_minor), { transfer_id: t.id });
      await notify(t.user_id, "transfer_failed", "A transfer was reversed", `${formatMoney(Number(t.amount_minor), ccy as "NGN")} to ${t.dest_label} was returned to your salary account.`,
        { mail: transferReversedEmail(env.appUrl, { destination: destName(t), amount: moneyLabel(Number(t.amount_minor), ccy), reference: t.reference }) });
      return "failed";
    }
    // reversed before we saw success → same as failed
  }
  const upd = must(await db().from("transfers").update({ status: "failed", last_error: error ?? "Transfer failed", updated_at: now }).eq("id", t.id).in("status", ["pending", "retrying"]).select("id"), "fail") as unknown[];
  if (upd.length) {
    await move(`xfer:${t.id}:release:${att.attempt}`, "transfer_released", `Returned from ${t.dest_label}`, transit, collection, Number(t.amount_minor), { transfer_id: t.id });
    // email only once retries are used up; earlier failures are retried automatically and stay in-app
    await notify(t.user_id, "transfer_failed", "Transfer failed", `${formatMoney(Number(t.amount_minor), ccy as "NGN")} to ${t.dest_label} failed: ${error ?? "unknown error"}. ${t.attempts < MAX_ATTEMPTS ? "We'll retry automatically." : "Retry it from Transactions."}`,
      t.attempts >= MAX_ATTEMPTS ? { mail: transferFailedEmail(env.appUrl, { destination: destName(t), amount: moneyLabel(Number(t.amount_minor), ccy), reference: reference }) } : {});
  }
  return "failed";
}

/** "Rent Wallet" / "Ada Obi": the destination as the emails show it. */
const destName = (t: Transfer) => t.dest_type === "wallet" ? t.dest_label : t.dest_label.replace(/^Transfer to /, "");

/** Figma "Disbursement receipt" email for one settled transfer (email only; the in-app feed already shows the run). */
async function sendReceipt(t: Transfer, currency: string, timeZone?: string | null) {
  const r = { destName: destName(t).replace(/ Wallet$/, ""), destType: t.dest_type, amount: plainAmount(Number(t.amount_minor)), currency, when: receiptDate(new Date(), timeZone || "Africa/Lagos"), reference: t.reference };
  await notify(t.user_id, "disbursement_receipt", "Disbursement receipt", `${currency} ${r.amount} to ${r.destName}`, { push: false, mail: disbursementReceiptEmail(env.appUrl, r) });
}

async function markFailed(t: Transfer, reason: string) {
  await db().from("transfers").update({ status: "failed", last_error: reason, attempts: MAX_ATTEMPTS, updated_at: new Date().toISOString() }).eq("id", t.id);
  const { data: p } = await db().from("profiles").select("currency").eq("id", t.user_id).single();
  await notify(t.user_id, "transfer_failed", "Transfer not sent", `${t.dest_label}: ${reason}`,
    { mail: transferNotSentEmail(env.appUrl, { destination: destName(t), amount: moneyLabel(Number(t.amount_minor), p?.currency ?? "NGN") }) });
}

/** Retry only this failed transfer, with a fresh provider reference. Concurrent retries: one wins the claim. */
export async function retryTransfer(transferId: string, userId?: string): Promise<{ ok: boolean; message: string }> {
  let q = db().from("transfers").select("*").eq("id", transferId);
  if (userId) q = q.eq("user_id", userId);
  const t = must(await q.maybeSingle(), "transfer") as Transfer | null;
  if (!t) return { ok: false, message: "Transfer not found" };
  if (t.status !== "failed" || t.dest_type !== "beneficiary") return { ok: false, message: "Only failed beneficiary transfers can be retried" };
  const attempt = t.attempts + 1;
  const reference = `${t.reference.replace(/-\d+$/, "")}-${attempt}`;
  const claimed = must(await db().from("transfers").update({ status: "retrying", attempts: attempt, reference, updated_at: new Date().toISOString() })
    .eq("id", t.id).eq("status", "failed").eq("attempts", t.attempts).select("*"), "claim retry") as Transfer[];
  if (!claimed.length) return { ok: false, message: "Retry already in progress" };
  await db().from("transfer_attempts").insert({ reference, transfer_id: t.id, attempt });
  const profile = must(await db().from("profiles").select("*").eq("id", t.user_id).single(), "profile") as Profile;
  if (profile.kyc_status !== "approved") { await applyTransferStatus(reference, "failed", "KYC not approved"); return { ok: false, message: "KYC required" }; }
  const b = must(await db().from("beneficiaries").select("*").eq("id", t.beneficiary_id!).single(), "beneficiary") as Beneficiary;
  const { collection, transit } = await ensureLedgerAccounts(t.user_id, profile.currency);
  if ((await balance(collection)) < Number(t.amount_minor)) {
    await applyTransferStatus(reference, "failed", "Insufficient funds in salary account");
    return { ok: false, message: "Insufficient funds" };
  }
  await notify(t.user_id, "transfer_retrying", "Retrying a transfer", `Retrying ${formatMoney(Number(t.amount_minor), profile.currency)} to ${t.dest_label} (attempt ${attempt}).`, { email: false });
  await audit(t.user_id, "transfer.retry", "transfer", t.id, { attempt });
  const status = await dispatch(profile, claimed[0], b, collection, transit, attempt);
  return { ok: status !== "failed", message: status === "success" ? "Transfer sent" : status === "pending" ? "Transfer is processing" : "Retry failed" };
}

/** Record a provider pay-in (webhook or sandbox) exactly once, credit the collection account, split if configured. */
export async function recordPayIn(input: { provider: string; providerRef: string; accountRef: string; amountMinor: number; currency: string; source?: string }) {
  const userId = input.accountRef;
  const prof = must(await db().from("profiles").select("*").eq("id", userId).maybeSingle(), "profile") as Profile | null;
  if (!prof) throw new Error("Unknown collection account reference");
  if (prof.currency !== input.currency) throw new Error("Currency mismatch for collection account");
  const ins = await db().from("pay_ins").insert({
    user_id: userId, amount_minor: input.amountMinor, currency: input.currency, source: input.source ?? "Salary", provider: input.provider, provider_ref: input.providerRef,
  }).select("*").single();
  if (ins.error) {
    if (isUniqueViolation(ins.error)) return { duplicate: true as const };
    throw new Error(ins.error.message);
  }
  const p = ins.data as PayIn;
  const { collection } = await ensureLedgerAccounts(userId, prof.currency);
  const entry = await move(`payin:${input.provider}:${input.providerRef}`, "payin", `Salary received`, await externalAccount(prof.currency), collection, input.amountMinor, { pay_in_id: p.id });
  await db().from("pay_ins").update({ ledger_entry_id: entry }).eq("id", p.id);
  await notify(userId, "payin_received", "Income received", `${formatMoney(input.amountMinor, prof.currency)} arrived in your salary account.`, { email: false });
  await audit(userId, "payin.received", "pay_in", p.id, { amount: input.amountMinor, provider: input.provider });
  let run: RunOutcome | null = null;
  if (prof.pay_cycle_mode === "each_payin") run = await runSplit(userId, "payin", `payin:${p.id}`);
  return { duplicate: false as const, payInId: p.id, run };
}

async function outboundSince(userId: string, since: Date) {
  const rows = must(await db().from("transfers").select("amount_minor, status").eq("user_id", userId).eq("dest_type", "beneficiary").gte("created_at", since.toISOString()).neq("status", "failed"), "outbound") as { amount_minor: number }[];
  return rows.reduce((s, r) => s + Number(r.amount_minor), 0);
}
const startOfDay = () => { const d = new Date(); d.setUTCHours(0, 0, 0, 0); return d; };

/** Reconcile in-flight transfers against the provider's record of truth, and the transit ledger against open transfers. */
export async function reconcile(): Promise<{ checked: number; fixed: number; issues: number }> {
  const cutoff = new Date(Date.now() - 2 * 60_000).toISOString();
  const open = must(await db().from("transfers").select("*").in("status", ["pending", "retrying"]).lt("updated_at", cutoff).limit(100), "open transfers") as Transfer[];
  let fixed = 0, issues = 0;
  for (const t of open) {
    const { data: prof } = await db().from("profiles").select("country").eq("id", t.user_id).single();
    const provider = paymentsFor(prof?.country ?? "NG");
    const s = await provider.getTransferStatus(t.reference).catch(() => ({ found: false, status: "pending" as const }));
    if (!s.found) {
      issues++;
      await db().from("reconciliation_issues").insert({ transfer_id: t.id, kind: "missing_at_provider", detail: { reference: t.reference } });
      continue;
    }
    if (s.status !== "pending") { await applyTransferStatus(t.reference, s.status); fixed++; }
  }
  // success in our books must be success at the provider (sample recent ones)
  const recent = must(await db().from("transfers").select("id, reference, user_id, profiles(country)").eq("status", "success").eq("dest_type", "beneficiary").gte("updated_at", new Date(Date.now() - 86_400_000).toISOString()).limit(50), "recent") as (Transfer & { profiles: { country: string } | null })[];
  for (const t of recent) {
    const s = await paymentsFor(t.profiles?.country ?? "NG").getTransferStatus(t.reference).catch(() => null);
    if (s?.found && s.status === "failed") { issues++; await db().from("reconciliation_issues").insert({ transfer_id: t.id, kind: "status_mismatch", detail: { ours: "success", provider: "failed" } }); }
  }
  return { checked: open.length, fixed, issues };
}
