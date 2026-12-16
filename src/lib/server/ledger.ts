import "server-only";
import { db, isUniqueViolation, must } from "./supabase";

export type AccountKind = "collection" | "wallet" | "transit" | "external";
export interface Line { account_id: string; amount_minor: number }

async function findOrCreate(userId: string | null, kind: AccountKind, currency: string, name: string): Promise<string> {
  const q = db().from("ledger_accounts").select("id").eq("kind", kind).eq("currency", currency);
  const found = must(await (userId ? q.eq("user_id", userId) : q.is("user_id", null)).maybeSingle(), "ledger lookup") as { id: string } | null;
  if (found) return found.id;
  const ins = await db().from("ledger_accounts").insert({ user_id: userId, kind, currency, name }).select("id").single();
  if (ins.error && isUniqueViolation(ins.error)) return findOrCreate(userId, kind, currency, name);
  return must(ins, "ledger create").id;
}

export async function ensureLedgerAccounts(userId: string, currency: string) {
  const [collection, transit] = await Promise.all([
    findOrCreate(userId, "collection", currency, "Salary collection"),
    findOrCreate(userId, "transit", currency, "Transfers in flight"),
  ]);
  return { collection, transit };
}
export const externalAccount = (currency: string) => findOrCreate(null, "external", currency, `Provider clearing ${currency}`);

export async function createWalletAccount(userId: string, currency: string, name: string) {
  return must(await db().from("ledger_accounts").insert({ user_id: userId, kind: "wallet", currency, name }).select("id").single(), "wallet account").id as string;
}

/** Post a balanced, idempotent journal entry (enforced in Postgres by post_journal). */
export async function post(key: string, kind: string, memo: string, lines: Line[], meta: Record<string, unknown> = {}): Promise<string> {
  return must(await db().rpc("post_journal", { p_key: key, p_kind: kind, p_memo: memo, p_lines: lines, p_meta: meta }), `journal ${kind}`) as string;
}
export const move = (key: string, kind: string, memo: string, from: string, to: string, amount: number, meta: Record<string, unknown> = {}) =>
  post(key, kind, memo, [{ account_id: from, amount_minor: -amount }, { account_id: to, amount_minor: amount }], meta);

export async function balances(accountIds: string[]): Promise<Record<string, number>> {
  if (!accountIds.length) return {};
  const rows = must(await db().from("account_balances").select("account_id, balance_minor").in("account_id", accountIds), "balances") as { account_id: string; balance_minor: number }[];
  return Object.fromEntries(rows.map((r) => [r.account_id, Number(r.balance_minor)]));
}
export async function balance(accountId: string) { return (await balances([accountId]))[accountId] ?? 0; }
