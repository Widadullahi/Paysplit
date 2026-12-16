/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { PGlite, types } from "@electric-sql/pglite";
import { cookies } from "next/headers";
import { env } from "./env";

export const LOCAL_SESSION_COOKIE = "ps_local_session";

const SESSION_SECRET = process.env.CRON_SECRET || process.env.LOCAL_AUTH_SECRET || "paysplit-local-fallback-secret";

const g = globalThis as unknown as {
  __paysplitPg?: PGlite;
  __paysplitPgInit?: Promise<PGlite>;
};

async function initDb(): Promise<PGlite> {
  const dataDir = process.env.PAYSPLIT_LOCAL_DB_DIR || "/tmp/paysplit-pglite";
  let pg: PGlite;
  try {
    pg = new PGlite(dataDir, {
      parsers: {
        [types.INT8]: (val: string) => Number(val),
      },
    });
    await pg.waitReady;
  } catch {
    pg = new PGlite({
      parsers: {
        [types.INT8]: (val: string) => Number(val),
      },
    });
    await pg.waitReady;
  }

  const check = await pg.query<{ exists: boolean }>(
    `select exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'profiles') as exists`
  );

  if (!check.rows[0]?.exists) {
    await pg.exec(`
      create schema if not exists auth;
      create table if not exists auth.users (
        id uuid primary key,
        email text unique not null,
        encrypted_password text not null,
        raw_user_meta_data jsonb not null default '{}',
        app_metadata jsonb not null default '{}',
        created_at timestamptz not null default now()
      );
      create or replace function auth.uid() returns uuid language sql as $$ select null::uuid $$;
      do $$ begin create role anon; exception when duplicate_object then null; end $$;
      do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
      do $$ begin create role service_role; exception when duplicate_object then null; end $$;
    `);

    const m1 = readFileSync(path.join(process.cwd(), "supabase/migrations/0001_init.sql"), "utf8")
      .replace("create extension if not exists pgcrypto;", "");
    await pg.exec(m1);

    const m3 = readFileSync(path.join(process.cwd(), "supabase/migrations/0003_rule_drafts_narration.sql"), "utf8");
    await pg.exec(m3);

    const m4 = readFileSync(path.join(process.cwd(), "supabase/migrations/0004_prd_v1_2.sql"), "utf8");
    await pg.exec(m4);
  } else {
    const m4 = readFileSync(path.join(process.cwd(), "supabase/migrations/0004_prd_v1_2.sql"), "utf8");
    await pg.exec(m4).catch(() => undefined);
  }

  g.__paysplitPg = pg;
  return pg;
}

export async function getLocalPg(): Promise<PGlite> {
  if (g.__paysplitPg) return g.__paysplitPg;
  g.__paysplitPgInit ??= initDb();
  return g.__paysplitPgInit;
}

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function checkPassword(password: string, stored: string): boolean {
  const [salt, hex] = stored.split(":");
  if (!salt || !hex) return false;
  const derived = scryptSync(password, salt, 64);
  const target = Buffer.from(hex, "hex");
  return derived.length === target.length && timingSafeEqual(derived, target);
}

function signSession(uid: string): string {
  const payload = Buffer.from(JSON.stringify({ uid, exp: Date.now() + 30 * 86_400_000 })).toString("base64url");
  const sig = createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string | undefined): string | null {
  if (!token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { uid?: string; exp?: number };
    if (!parsed.uid || !parsed.exp || Date.now() > parsed.exp) return null;
    return parsed.uid;
  } catch {
    return null;
  }
}

function normalizeRow(row: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(row)) {
    if (v instanceof Date) out[k] = v.toISOString();
    else if (typeof v === "bigint") out[k] = Number(v);
    else out[k] = v;
  }
  return out;
}

const ident = (name: string) => {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name)) throw new Error(`Invalid identifier: ${name}`);
  return `"${name}"`;
};

type Filter =
  | { kind: "eq"; col: string; val: unknown }
  | { kind: "neq"; col: string; val: unknown }
  | { kind: "gt"; col: string; val: unknown }
  | { kind: "gte"; col: string; val: unknown }
  | { kind: "lt"; col: string; val: unknown }
  | { kind: "lte"; col: string; val: unknown }
  | { kind: "like"; col: string; val: string }
  | { kind: "ilike"; col: string; val: string }
  | { kind: "in"; col: string; vals: unknown[] }
  | { kind: "is"; col: string; val: unknown }
  | { kind: "or"; expr: string };

interface JoinSpec {
  table: string;
  cols: string[];
}

function parseSelect(sel: string): { cols: string; joins: JoinSpec[] } {
  const joins: JoinSpec[] = [];
  const parts: string[] = [];
  let buf = "";
  let depth = 0;
  for (const ch of sel) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) {
      parts.push(buf.trim());
      buf = "";
    } else {
      buf += ch;
    }
  }
  if (buf.trim()) parts.push(buf.trim());

  const mainCols: string[] = [];
  for (const p of parts) {
    const m = /^([a-zA-Z_][a-zA-Z0-9_]*)\(([^)]+)\)$/.exec(p);
    if (m) {
      joins.push({ table: m[1], cols: m[2].split(",").map((c) => c.trim()).filter(Boolean) });
    } else {
      mainCols.push(p === "*" ? "*" : ident(p));
    }
  }
  if (joins.length && !mainCols.includes("*") && !mainCols.includes('"user_id"')) {
    mainCols.push('"user_id"');
  }
  return { cols: mainCols.length ? mainCols.join(", ") : "*", joins };
}

class LocalQueryBuilder implements PromiseLike<{ data: any; error: any; count?: number | null }> {
  private op: "select" | "insert" | "update" | "upsert" | "delete" = "select";
  private selectCols = "*";
  private joins: JoinSpec[] = [];
  private wantSelect = false;
  private countMode: "exact" | null = null;
  private headOnly = false;
  private payload: any = null;
  private filters: Filter[] = [];
  private orders: { col: string; asc: boolean }[] = [];
  private limitVal: number | null = null;
  private rangeVal: [number, number] | null = null;
  private singleMode: "single" | "maybeSingle" | null = null;

  constructor(private readonly table: string) {}

  select(columns = "*", opts?: { count?: "exact"; head?: boolean }) {
    if (this.op === "select") {
      const parsed = parseSelect(columns);
      this.selectCols = parsed.cols;
      this.joins = parsed.joins;
      this.countMode = opts?.count ?? null;
      this.headOnly = !!opts?.head;
    } else {
      const parsed = parseSelect(columns);
      this.selectCols = parsed.cols;
      this.joins = parsed.joins;
      this.wantSelect = true;
    }
    return this;
  }

  insert(rows: Record<string, any> | Record<string, any>[]) {
    this.op = "insert";
    this.payload = rows;
    return this;
  }

  update(patch: Record<string, any>) {
    this.op = "update";
    this.payload = patch;
    return this;
  }

  upsert(rows: Record<string, any> | Record<string, any>[]) {
    this.op = "upsert";
    this.payload = rows;
    return this;
  }

  delete() {
    this.op = "delete";
    return this;
  }

  eq(col: string, val: unknown) { this.filters.push({ kind: "eq", col, val }); return this; }
  neq(col: string, val: unknown) { this.filters.push({ kind: "neq", col, val }); return this; }
  gt(col: string, val: unknown) { this.filters.push({ kind: "gt", col, val }); return this; }
  gte(col: string, val: unknown) { this.filters.push({ kind: "gte", col, val }); return this; }
  lt(col: string, val: unknown) { this.filters.push({ kind: "lt", col, val }); return this; }
  lte(col: string, val: unknown) { this.filters.push({ kind: "lte", col, val }); return this; }
  like(col: string, val: string) { this.filters.push({ kind: "like", col, val }); return this; }
  ilike(col: string, val: string) { this.filters.push({ kind: "ilike", col, val }); return this; }
  in(col: string, vals: unknown[]) { this.filters.push({ kind: "in", col, vals }); return this; }
  is(col: string, val: unknown) { this.filters.push({ kind: "is", col, val }); return this; }
  or(expr: string) { this.filters.push({ kind: "or", expr }); return this; }

  order(col: string, opts?: { ascending?: boolean }) {
    this.orders.push({ col, asc: opts?.ascending ?? true });
    return this;
  }
  limit(n: number) { this.limitVal = n; return this; }
  range(from: number, to: number) { this.rangeVal = [from, to]; return this; }
  single() { this.singleMode = "single"; return this; }
  maybeSingle() { this.singleMode = "maybeSingle"; return this; }

  private buildWhere(params: unknown[]): string {
    if (!this.filters.length) return "";
    const clauses: string[] = [];
    const addParam = (v: unknown) => {
      params.push(v);
      return `$${params.length}`;
    };

    for (const f of this.filters) {
      if (f.kind === "eq") clauses.push(`${ident(f.col)} = ${addParam(f.val)}`);
      else if (f.kind === "neq") clauses.push(`${ident(f.col)} <> ${addParam(f.val)}`);
      else if (f.kind === "gt") clauses.push(`${ident(f.col)} > ${addParam(f.val)}`);
      else if (f.kind === "gte") clauses.push(`${ident(f.col)} >= ${addParam(f.val)}`);
      else if (f.kind === "lt") clauses.push(`${ident(f.col)} < ${addParam(f.val)}`);
      else if (f.kind === "lte") clauses.push(`${ident(f.col)} <= ${addParam(f.val)}`);
      else if (f.kind === "like") clauses.push(`${ident(f.col)} like ${addParam(f.val)}`);
      else if (f.kind === "ilike") clauses.push(`${ident(f.col)} ilike ${addParam(f.val)}`);
      else if (f.kind === "is") clauses.push(f.val === null ? `${ident(f.col)} is null` : `${ident(f.col)} is not null`);
      else if (f.kind === "in") {
        if (!f.vals.length) clauses.push("false");
        else {
          const placeholders = f.vals.map((v) => addParam(v)).join(", ");
          clauses.push(`${ident(f.col)} in (${placeholders})`);
        }
      } else if (f.kind === "or") {
        const sub = f.expr.split(",").map((part) => {
          const m = /^([a-zA-Z_][a-zA-Z0-9_]*)\.(ilike|like|eq)\.(.+)$/.exec(part.trim());
          if (!m) return "true";
          const [, col, op, val] = m;
          const sqlOp = op === "eq" ? "=" : op;
          return `${ident(col)} ${sqlOp} ${addParam(val)}`;
        });
        clauses.push(`(${sub.join(" or ")})`);
      }
    }
    return ` where ${clauses.join(" and ")}`;
  }

  private async attachJoins(pg: PGlite, rows: Record<string, any>[]): Promise<Record<string, any>[]> {
    if (!this.joins.length || !rows.length) return rows;
    for (const j of this.joins) {
      if (j.table === "profiles") {
        const ids = Array.from(new Set(rows.map((r) => r.user_id).filter(Boolean)));
        const cols = Array.from(new Set(["id", ...j.cols])).map(ident).join(", ");
        const map = new Map<string, Record<string, any>>();
        if (ids.length) {
          const placeholders = ids.map((_, i) => `$${i + 1}`).join(", ");
          const res = await pg.query(`select ${cols} from "profiles" where "id" in (${placeholders})`, ids);
          for (const pr of res.rows as Record<string, any>[]) {
            const norm = normalizeRow(pr);
            map.set(norm.id, norm);
          }
        }
        for (const r of rows) {
          const pr = r.user_id ? map.get(r.user_id) ?? null : null;
          if (pr) {
            const picked: Record<string, any> = {};
            for (const c of j.cols) picked[c] = pr[c];
            r.profiles = picked;
          } else {
            r.profiles = null;
          }
        }
      }
    }
    return rows;
  }

  private async exec(): Promise<{ data: any; error: any; count?: number | null }> {
    try {
      const pg = await getLocalPg();
      const tbl = ident(this.table);
      const params: unknown[] = [];

      if (this.op === "select") {
        const where = this.buildWhere(params);
        let totalCount: number | null = null;
        if (this.countMode === "exact") {
          const cRes = await pg.query<{ c: number }>(`select count(*)::int as c from ${tbl}${where}`, params);
          totalCount = cRes.rows[0]?.c ?? 0;
        }
        if (this.headOnly) {
          return { data: null, error: null, count: totalCount };
        }
        const orderSql = this.orders.length
          ? ` order by ${this.orders.map((o) => `${ident(o.col)} ${o.asc ? "asc" : "desc"}`).join(", ")}`
          : "";
        let limitSql = "";
        if (this.rangeVal) {
          const [from, to] = this.rangeVal;
          limitSql = ` limit ${Math.max(0, to - from + 1)} offset ${Math.max(0, from)}`;
        } else if (this.limitVal !== null) {
          limitSql = ` limit ${this.limitVal}`;
        }
        const res = await pg.query(`select ${this.selectCols} from ${tbl}${where}${orderSql}${limitSql}`, params);
        const rows = await this.attachJoins(pg, (res.rows as Record<string, any>[]).map(normalizeRow));
        if (this.singleMode === "single") {
          if (rows.length !== 1) return { data: null, error: { message: "Row not found", code: "PGRST116" }, count: totalCount };
          return { data: rows[0], error: null, count: totalCount };
        }
        if (this.singleMode === "maybeSingle") {
          return { data: rows[0] ?? null, error: null, count: totalCount };
        }
        return { data: rows, error: null, count: totalCount };
      }

      if (this.op === "insert" || this.op === "upsert") {
        const list = Array.isArray(this.payload) ? this.payload : [this.payload];
        const cols = Object.keys(list[0] ?? {});
        const colList = cols.map(ident).join(", ");
        const valueTuples: string[] = [];
        for (const item of list) {
          const rowVals = cols.map((c) => {
            const v = item[c];
            params.push(v !== null && typeof v === "object" && !(v instanceof Date) ? JSON.stringify(v) : v);
            return `$${params.length}`;
          });
          valueTuples.push(`(${rowVals.join(", ")})`);
        }
        let conflictSql = "";
        if (this.op === "upsert") {
          const updCols = cols.filter((c) => c !== "id");
          conflictSql = updCols.length
            ? ` on conflict ("id") do update set ${updCols.map((c) => `${ident(c)} = excluded.${ident(c)}`).join(", ")}`
            : ` on conflict ("id") do nothing`;
        }
        const returning = this.wantSelect ? ` returning ${this.selectCols}` : "";
        const res = await pg.query(`insert into ${tbl} (${colList}) values ${valueTuples.join(", ")}${conflictSql}${returning}`, params);
        if (!this.wantSelect) return { data: null, error: null };
        const rows = (res.rows as Record<string, any>[]).map(normalizeRow);
        if (this.singleMode === "single") return { data: rows[0] ?? null, error: rows.length ? null : { message: "Insert failed" } };
        if (this.singleMode === "maybeSingle") return { data: rows[0] ?? null, error: null };
        return { data: rows, error: null };
      }

      if (this.op === "update") {
        const entries = Object.entries(this.payload as Record<string, any>);
        const sets = entries.map(([k, v]) => {
          params.push(v !== null && typeof v === "object" && !(v instanceof Date) ? JSON.stringify(v) : v);
          return `${ident(k)} = $${params.length}`;
        });
        const where = this.buildWhere(params);
        const returning = this.wantSelect ? ` returning ${this.selectCols}` : "";
        const res = await pg.query(`update ${tbl} set ${sets.join(", ")}${where}${returning}`, params);
        if (!this.wantSelect) return { data: null, error: null };
        const rows = (res.rows as Record<string, any>[]).map(normalizeRow);
        if (this.singleMode === "single") return { data: rows[0] ?? null, error: rows.length ? null : { message: "Row not found", code: "PGRST116" } };
        if (this.singleMode === "maybeSingle") return { data: rows[0] ?? null, error: null };
        return { data: rows, error: null };
      }

      if (this.op === "delete") {
        const where = this.buildWhere(params);
        await pg.query(`delete from ${tbl}${where}`, params);
        return { data: null, error: null };
      }

      return { data: null, error: null };
    } catch (e: any) {
      return { data: null, error: { message: e?.message ?? String(e), code: e?.code } };
    }
  }

  then<TResult1 = { data: any; error: any; count?: number | null }, TResult2 = never>(
    onfulfilled?: ((value: { data: any; error: any; count?: number | null }) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null
  ): Promise<TResult1 | TResult2> {
    return this.exec().then(onfulfilled, onrejected);
  }
}

function toAuthUser(row: { id: string; email: string; raw_user_meta_data: any; app_metadata: any; created_at: any }) {
  return {
    id: row.id,
    email: row.email,
    user_metadata: row.raw_user_meta_data ?? {},
    app_metadata: row.app_metadata ?? {},
    identities: [{ id: row.id, user_id: row.id, identity_data: { email: row.email }, provider: "email" }],
    created_at: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
  };
}

export function createLocalDbClient() {
  return {
    from(table: string) {
      return new LocalQueryBuilder(table);
    },
    async rpc(fn: string, args: Record<string, any>) {
      try {
        const pg = await getLocalPg();
        if (fn === "post_journal") {
          const r = await pg.query<{ post_journal: string }>(
            `select post_journal($1, $2, $3, $4::jsonb, $5::jsonb) as post_journal`,
            [args.p_key, args.p_kind, args.p_memo, JSON.stringify(args.p_lines ?? []), JSON.stringify(args.p_meta ?? {})]
          );
          return { data: r.rows[0]?.post_journal, error: null };
        }
        if (fn === "hit_rate_limit") {
          const r = await pg.query<{ hit_rate_limit: boolean }>(
            `select hit_rate_limit($1, $2, $3) as hit_rate_limit`,
            [args.p_key, args.p_window_seconds, args.p_max]
          );
          return { data: r.rows[0]?.hit_rate_limit, error: null };
        }
        return { data: null, error: { message: `Unknown RPC: ${fn}` } };
      } catch (e: any) {
        return { data: null, error: { message: e?.message ?? String(e), code: e?.code } };
      }
    },
    auth: {
      admin: {
        async getUserById(userId: string) {
          const pg = await getLocalPg();
          const res = await pg.query<any>(`select * from auth.users where id = $1`, [userId]);
          if (!res.rows[0]) return { data: { user: null }, error: { message: "User not found" } };
          return { data: { user: toAuthUser(res.rows[0]) }, error: null };
        },
        async updateUserById(userId: string, attrs: { app_metadata?: Record<string, any>; password?: string }) {
          const pg = await getLocalPg();
          if (attrs.app_metadata !== undefined) {
            await pg.query(`update auth.users set app_metadata = $1::jsonb where id = $2`, [JSON.stringify(attrs.app_metadata), userId]);
          }
          if (attrs.password !== undefined) {
            await pg.query(`update auth.users set encrypted_password = $1 where id = $2`, [hashPassword(attrs.password), userId]);
          }
          const res = await pg.query<any>(`select * from auth.users where id = $1`, [userId]);
          return { data: { user: res.rows[0] ? toAuthUser(res.rows[0]) : null }, error: null };
        },
        async generateLink(opts: { type: string; email: string }) {
          const pg = await getLocalPg();
          const res = await pg.query<any>(`select id, email, app_metadata from auth.users where email = $1`, [opts.email.toLowerCase()]);
          if (!res.rows[0]) return { data: null, error: { message: "User not found" } };
          const token = randomBytes(24).toString("hex");
          const meta = { ...(res.rows[0].app_metadata ?? {}), recovery_token: token, recovery_exp: Date.now() + 3600_000 };
          await pg.query(`update auth.users set app_metadata = $1::jsonb where id = $2`, [JSON.stringify(meta), res.rows[0].id]);
          return { data: { properties: { hashed_token: token } }, error: null };
        },
      },
    },
  };
}

export async function createLocalServerAuthClient() {
  const jar = await cookies();
  const base = createLocalDbClient();

  async function currentUser() {
    const uid = verifySessionToken(jar.get(LOCAL_SESSION_COOKIE)?.value);
    if (!uid) return null;
    const pg = await getLocalPg();
    const res = await pg.query<any>(`select * from auth.users where id = $1`, [uid]);
    return res.rows[0] ? toAuthUser(res.rows[0]) : null;
  }

  function setSessionCookie(uid: string) {
    jar.set(LOCAL_SESSION_COOKIE, signSession(uid), {
      httpOnly: true,
      secure: env.appUrl.startsWith("https://"),
      sameSite: "lax",
      maxAge: 30 * 86_400,
      path: "/",
    });
  }

  return {
    ...base,
    auth: {
      ...base.auth,
      async getUser() {
        const user = await currentUser();
        return { data: { user }, error: null };
      },
      async signUp({ email, password, options }: { email: string; password: string; options?: { data?: Record<string, any> } }) {
        const pg = await getLocalPg();
        const normEmail = email.trim().toLowerCase();
        const existing = await pg.query<any>(`select id from auth.users where email = $1`, [normEmail]);
        if (existing.rows[0]) {
          return { data: { user: { id: existing.rows[0].id, email: normEmail, identities: [] }, session: null }, error: null };
        }
        const id = randomUUID();
        const meta = options?.data ?? {};
        await pg.query(
          `insert into auth.users (id, email, encrypted_password, raw_user_meta_data, app_metadata) values ($1, $2, $3, $4::jsonb, '{}'::jsonb)`,
          [id, normEmail, hashPassword(password), JSON.stringify(meta)]
        );
        await pg.query(
          `insert into profiles (id, email, first_name, last_name) values ($1, $2, $3, $4) on conflict (id) do nothing`,
          [id, normEmail, meta.first_name ?? "", meta.last_name ?? ""]
        );
        const res = await pg.query<any>(`select * from auth.users where id = $1`, [id]);
        setSessionCookie(id);
        return { data: { user: toAuthUser(res.rows[0]), session: { access_token: "local" } }, error: null };
      },
      async signInWithPassword({ email, password }: { email: string; password: string }) {
        const pg = await getLocalPg();
        const normEmail = email.trim().toLowerCase();
        const res = await pg.query<any>(`select * from auth.users where email = $1`, [normEmail]);
        const row = res.rows[0];
        if (!row || !checkPassword(password, row.encrypted_password)) {
          return { data: { user: null, session: null }, error: { message: "Invalid login credentials" } };
        }
        setSessionCookie(row.id);
        return { data: { user: toAuthUser(row), session: { access_token: "local" } }, error: null };
      },
      async signOut() {
        jar.delete(LOCAL_SESSION_COOKIE);
        return { error: null };
      },
      async updateUser({ password }: { password?: string }) {
        const user = await currentUser();
        if (!user) return { data: { user: null }, error: { message: "Not authenticated" } };
        if (password) {
          const pg = await getLocalPg();
          await pg.query(`update auth.users set encrypted_password = $1 where id = $2`, [hashPassword(password), user.id]);
        }
        return { data: { user }, error: null };
      },
      async verifyOtp({ type, token_hash }: { type: string; token_hash: string }) {
        if (type === "recovery") {
          const pg = await getLocalPg();
          const res = await pg.query<any>(`select * from auth.users where app_metadata->>'recovery_token' = $1`, [token_hash]);
          const row = res.rows[0];
          const exp = Number(row?.app_metadata?.recovery_exp ?? 0);
          if (!row || Date.now() > exp) return { error: { message: "Expired recovery link" } };
          const nextMeta = { ...(row.app_metadata ?? {}) };
          delete nextMeta.recovery_token;
          delete nextMeta.recovery_exp;
          await pg.query(`update auth.users set app_metadata = $1::jsonb where id = $2`, [JSON.stringify(nextMeta), row.id]);
          setSessionCookie(row.id);
          return { error: null };
        }
        return { error: { message: "Invalid verification link" } };
      },
      async exchangeCodeForSession() {
        return { error: { message: "Not supported in local mode" } };
      },
      async resetPasswordForEmail() {
        return { data: {}, error: null };
      },
    },
  };
}

export async function verifyLocalPassword(email: string, password: string): Promise<boolean> {
  const pg = await getLocalPg();
  const res = await pg.query<any>(`select encrypted_password from auth.users where email = $1`, [email.trim().toLowerCase()]);
  const row = res.rows[0];
  return !!row && checkPassword(password, row.encrypted_password);
}
