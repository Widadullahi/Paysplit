import "server-only";
import { nextRunDate } from "@/lib/core/cycle";
import { percentOf } from "@/lib/core/money";
import { balances, ensureLedgerAccounts } from "./ledger";
import { db, must } from "./supabase";
import type { Beneficiary, Notification, PayIn, Profile, SplitRule, Transfer, Wallet } from "./types";

export async function getWallets(userId: string) {
  const ws = must(await db().from("wallets").select("*").eq("user_id", userId).eq("archived", false).order("created_at"), "wallets") as Wallet[];
  const bal = await balances(ws.map((w) => w.ledger_account_id));
  return ws.map((w) => ({ ...w, balance: bal[w.ledger_account_id] ?? 0 }));
}
export type WalletWithBalance = Awaited<ReturnType<typeof getWallets>>[number];

export const getBeneficiaries = async (userId: string) =>
  must(await db().from("beneficiaries").select("*").eq("user_id", userId).eq("archived", false).order("created_at"), "beneficiaries") as Beneficiary[];

export const getRules = async (userId: string) =>
  must(await db().from("split_rules").select("*").eq("user_id", userId).order("priority").order("created_at"), "rules") as SplitRule[];

/** What each active rule would take from the given base (default: monthly salary baseline). */
export function projectRule(r: SplitRule, base: number) { return r.method === "fixed" ? Number(r.value) : percentOf(base, Number(r.value)); }

export async function getMain(profile: Profile) {
  const { collection, transit } = await ensureLedgerAccounts(profile.id, profile.currency);
  const b = await balances([collection, transit]);
  const { data: va } = await db().from("virtual_accounts").select("*").eq("user_id", profile.id).maybeSingle();
  const held = must(await db().from("pay_ins").select("amount_minor").eq("user_id", profile.id).eq("status", "held"), "held") as PayIn[];
  return { main: b[collection] ?? 0, inFlight: b[transit] ?? 0, account: va as null | { account_number: string; account_name: string; bank_name: string }, heldMinor: held.reduce((s, p) => s + Number(p.amount_minor), 0), heldCount: held.length };
}

export interface ActivityRow { id: string; kind: "in" | "wallet" | "beneficiary"; reference: string; label: string; category: string; date: string; status: string; amount: number; href?: string }

/** Status filter values shown on Transactions, mapped onto transfer and pay-in states. */
export const ACTIVITY_STATUSES = [
  ["pending", "Pending"], ["processing", "Processing"], ["retrying", "Retrying"], ["success", "Successful"],
  ["failed", "Failed, returned to salary"], ["partial", "Partially completed"],
] as const;

export async function getActivity(userId: string, opts: { filter?: string; q?: string; page?: number; pageSize?: number; walletId?: string; beneficiaryId?: string; status?: string; from?: string; to?: string } = {}) {
  const pageSize = opts.pageSize ?? 10, page = Math.max(1, opts.page ?? 1);
  const q = (opts.q ?? "").trim().replace(/[%,()]/g, "");
  const day = /^\d{4}-\d{2}-\d{2}$/;
  const from = opts.from && day.test(opts.from) ? `${opts.from}T00:00:00+01:00` : undefined;
  const to = opts.to && day.test(opts.to) ? `${opts.to}T23:59:59.999+01:00` : undefined;
  const status = opts.status ?? "";
  // "Partially completed" = items from split runs that ended partial.
  let partialRuns: string[] | null = null;
  if (status === "partial") partialRuns = ((await db().from("split_runs").select("id").eq("user_id", userId).eq("status", "partial")).data ?? []).map((r) => r.id as string);
  const legacy = ["success", "failed", "pending", "retrying"].includes(opts.filter ?? "") ? opts.filter! : "";
  const tStatus = status === "processing" ? "none" : status === "partial" ? "" : status || legacy;

  let tq = db().from("transfers").select("*", { count: "exact" }).eq("user_id", userId);
  if (opts.filter === "wallet") tq = tq.eq("dest_type", "wallet");
  if (opts.filter === "beneficiary") tq = tq.eq("dest_type", "beneficiary");
  if (opts.walletId) tq = tq.eq("wallet_id", opts.walletId);
  if (opts.beneficiaryId) tq = tq.eq("beneficiary_id", opts.beneficiaryId);
  if (tStatus) tq = tq.eq("status", tStatus);
  if (partialRuns) tq = tq.in("run_id", partialRuns.length ? partialRuns : ["00000000-0000-0000-0000-000000000000"]);
  if (from) tq = tq.gte("created_at", from);
  if (to) tq = tq.lte("created_at", to);
  if (q) tq = tq.or(`dest_label.ilike.%${q}%,reference.ilike.%${q}%,category.ilike.%${q}%,rule_name.ilike.%${q}%`);

  const payInStatus: Record<string, string> = { pending: "held", processing: "splitting", success: "split" };
  const includeIn = !opts.walletId && !opts.beneficiaryId && !legacy && (!opts.filter || opts.filter === "all" || opts.filter === "income") && (!status || status in payInStatus || status === "partial");
  const includeOut = opts.filter !== "income" && tStatus !== "none";
  let pq = db().from("pay_ins").select("*", { count: "exact" }).eq("user_id", userId);
  if (status in payInStatus) pq = pq.eq("status", payInStatus[status]);
  if (partialRuns) pq = pq.in("split_run_id", partialRuns.length ? partialRuns : ["00000000-0000-0000-0000-000000000000"]);
  if (from) pq = pq.gte("received_at", from);
  if (to) pq = pq.lte("received_at", to);
  if (q) pq = pq.or(`provider_ref.ilike.%${q}%,source.ilike.%${q}%`);
  const take = page * pageSize; // merge-sort the first N of both streams
  const [t, p] = await Promise.all([
    includeOut ? tq.order("created_at", { ascending: false }).range(0, take - 1) : Promise.resolve({ data: [], count: 0 }),
    includeIn ? pq.order("received_at", { ascending: false }).range(0, take - 1) : Promise.resolve({ data: [], count: 0 }),
  ]);
  const inStatus = (s: PayIn["status"]) => (s === "held" ? "pending" : s === "splitting" ? "processing" : "success");
  const rows: ActivityRow[] = [
    ...((t.data ?? []) as Transfer[]).map((x) => ({ id: x.id, kind: x.dest_type, reference: x.reference, label: x.dest_label, category: x.category, date: x.created_at, status: x.status, amount: -Number(x.amount_minor), href: `/transactions/${x.id}` })),
    ...((p.data ?? []) as PayIn[]).map((x) => ({ id: x.id, kind: "in" as const, reference: x.provider_ref, label: `Income from ${x.source}`, category: "Salary", date: x.received_at, status: inStatus(x.status), amount: Number(x.amount_minor), href: `/transactions/in-${x.id}` })),
  ].sort((a, b) => b.date.localeCompare(a.date)).slice((page - 1) * pageSize, page * pageSize);
  return { rows, total: (t.count ?? 0) + (p.count ?? 0), page, pageSize };
}

export async function getNotifications(userId: string, limit = 20) {
  return must(await db().from("notifications").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(limit), "notifications") as Notification[];
}

/** Monthly inflow vs outflow for the last n months (for the cash-flow chart and analytics). */
export async function getMonthlyFlow(userId: string, months = 9) {
  const since = new Date(); since.setUTCMonth(since.getUTCMonth() - (months - 1), 1); since.setUTCHours(0, 0, 0, 0);
  const [{ data: ins }, { data: outs }] = await Promise.all([
    db().from("pay_ins").select("amount_minor, received_at").eq("user_id", userId).gte("received_at", since.toISOString()),
    db().from("transfers").select("amount_minor, created_at, dest_type, status").eq("user_id", userId).gte("created_at", since.toISOString()).neq("status", "failed"),
  ]);
  const buckets = Array.from({ length: months }, (_, i) => {
    const d = new Date(since); d.setUTCMonth(since.getUTCMonth() + i);
    return { key: d.toISOString().slice(0, 7), label: d.toLocaleString("en", { month: "short", year: "2-digit", timeZone: "UTC" }).replace(" ", " "), inflow: 0, wallets: 0, beneficiaries: 0 };
  });
  const idx = new Map(buckets.map((b, i) => [b.key, i]));
  for (const r of ins ?? []) { const i = idx.get(String(r.received_at).slice(0, 7)); if (i !== undefined) buckets[i].inflow += Number(r.amount_minor); }
  for (const r of outs ?? []) { const i = idx.get(String(r.created_at).slice(0, 7)); if (i !== undefined) buckets[i][r.dest_type === "wallet" ? "wallets" : "beneficiaries"] += Number(r.amount_minor); }
  return buckets;
}

export async function getDashboard(profile: Profile) {
  const [main, wallets, rules, bens, activity, flow, lastRun] = await Promise.all([
    getMain(profile), getWallets(profile.id), getRules(profile.id), getBeneficiaries(profile.id),
    getActivity(profile.id, { pageSize: 5 }), getMonthlyFlow(profile.id),
    db().from("split_runs").select("*").eq("user_id", profile.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const active = rules.filter((r) => r.active);
  const base = profile.monthly_salary_minor || main.heldMinor || 0;
  const toWallets = active.filter((r) => r.dest_type === "wallet").reduce((s, r) => s + projectRule(r, base), 0);
  const toBens = active.filter((r) => r.dest_type === "beneficiary").reduce((s, r) => s + projectRule(r, base), 0);
  const nextRun = profile.pay_cycle_mode === "fixed_day" ? nextRunDate(new Date(), profile.timezone, profile.payday_day) : null;
  return {
    main, wallets, rules, active, bens, activity, flow, lastRun: lastRun.data,
    base, toWallets, toBens, allocated: toWallets + toBens, remaining: Math.max(0, base - toWallets - toBens), nextRun,
    walletTotal: wallets.reduce((s, w) => s + w.balance, 0),
    fundReady: main.main >= toWallets + toBens && main.main > 0,
  };
}

/** Wallet detail stat cards (Figma 6479:12310): everything ever credited, and everything moved back out. */
export async function getWalletTotals(ledgerAccountId: string) {
  const rows = must(await db().from("journal_lines").select("amount_minor").eq("account_id", ledgerAccountId), "wallet lines") as { amount_minor: number }[];
  let allocated = 0, movedBack = 0;
  for (const r of rows) { const a = Number(r.amount_minor); if (a > 0) allocated += a; else movedBack -= a; }
  return { allocated, movedBack };
}
