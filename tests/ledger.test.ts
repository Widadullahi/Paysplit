import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";

let db: PGlite;
const uid = "11111111-1111-1111-1111-111111111111";
let main: string, wallet: string, ext: string;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql as $$ select null::uuid $$;
    create role anon; create role authenticated; create role service_role;`);
  await db.exec(readFileSync("supabase/migrations/0001_init.sql", "utf8").replace("create extension if not exists pgcrypto;", ""));
  await db.exec(readFileSync("supabase/migrations/0004_prd_v1_2.sql", "utf8"));
  await db.exec(`insert into auth.users values ('${uid}'); insert into profiles(id,email) values ('${uid}','a@b.c');`);
  const mk = async (user: string | null, kind: string) =>
    (await db.query<{ id: string }>(`insert into ledger_accounts(user_id,kind,name) values (${user ? `'${user}'` : "null"},'${kind}','x') returning id`)).rows[0].id;
  main = await mk(uid, "collection"); wallet = await mk(uid, "wallet"); ext = await mk(null, "external");
});

const post = (key: string, lines: { account_id: string; amount_minor: number }[]) =>
  db.query<{ post_journal: string }>(`select post_journal($1,'t','m',$2::jsonb)`, [key, JSON.stringify(lines)]);
const bal = async (id: string) => Number((await db.query<{ balance_minor: string }>(`select balance_minor from account_balances where account_id=$1`, [id])).rows[0].balance_minor);

describe("ledger", () => {
  it("posts balanced entries and derives balances", async () => {
    await post("k1", [{ account_id: ext, amount_minor: -500000 }, { account_id: main, amount_minor: 500000 }]);
    await post("k2", [{ account_id: main, amount_minor: -200000 }, { account_id: wallet, amount_minor: 200000 }]);
    expect(await bal(main)).toBe(300000);
    expect(await bal(wallet)).toBe(200000);
    expect(await bal(ext)).toBe(-500000);
  });
  it("is idempotent on the key", async () => {
    const a = await post("k3", [{ account_id: main, amount_minor: -1 }, { account_id: wallet, amount_minor: 1 }]);
    const b = await post("k3", [{ account_id: main, amount_minor: -1 }, { account_id: wallet, amount_minor: 1 }]);
    expect(a.rows[0].post_journal).toBe(b.rows[0].post_journal);
    expect(await bal(wallet)).toBe(200001);
  });
  it("rejects unbalanced entries", async () => {
    await expect(post("bad", [{ account_id: main, amount_minor: -5 }, { account_id: wallet, amount_minor: 4 }])).rejects.toThrow(/unbalanced/);
  });
  it("is append-only", async () => {
    await expect(db.exec(`update journal_lines set amount_minor = 1`)).rejects.toThrow(/immutable/);
    await expect(db.exec(`delete from journal_entries`)).rejects.toThrow(/immutable/);
  });
  it("rate limiter blocks after max hits", async () => {
    const ok = async () => (await db.query<{ hit_rate_limit: boolean }>(`select hit_rate_limit('ip:1',60,2)`)).rows[0].hit_rate_limit;
    expect([await ok(), await ok(), await ok()]).toEqual([true, true, false]);
  });
  it("enforces payday 1-31 and one split rule per destination", async () => {
    await expect(db.exec(`update profiles set payday_day = 31 where id = '${uid}'`)).resolves.toBeDefined();
    await expect(db.exec(`update profiles set payday_day = 32 where id = '${uid}'`)).rejects.toThrow();
    const wRow = await db.query<{ id: string }>(`insert into wallets(user_id, ledger_account_id, name) values ('${uid}', '${wallet}', 'Rent') returning id`);
    const wid = wRow.rows[0].id;
    await db.exec(`insert into split_rules(user_id, name, priority, dest_type, wallet_id, method, value) values ('${uid}', 'Rent 1', 1, 'wallet', '${wid}', 'fixed', 10000)`);
    await expect(
      db.exec(`insert into split_rules(user_id, name, priority, dest_type, wallet_id, method, value) values ('${uid}', 'Rent 2', 2, 'wallet', '${wid}', 'fixed', 20000)`),
    ).rejects.toThrow();
  });
});
