/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { env, required } from "./env";
import { createLocalDbClient, createLocalServerAuthClient, verifyLocalPassword } from "./local-supabase";

export const hasSupabaseConfig = () => !!(env.supabaseUrl && env.supabaseAnon && env.supabaseService);

/** Cookie-bound client: identifies the signed-in user (auth only). */
export async function supabaseServer(): Promise<any> {
  if (!env.supabaseUrl || !env.supabaseAnon) {
    return createLocalServerAuthClient();
  }
  const store = await cookies();
  return createServerClient(required(env.supabaseUrl, "NEXT_PUBLIC_SUPABASE_URL"), required(env.supabaseAnon, "NEXT_PUBLIC_SUPABASE_ANON_KEY"), {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try { list.forEach(({ name, value, options }) => store.set(name, value, options)); } catch { /* called from a Server Component */ }
      },
    },
  });
}

let admin: SupabaseClient | null = null;
/** Service-role client. Server only; every query through it must be scoped by a verified user id. */
export function db(): SupabaseClient {
  if (!hasSupabaseConfig()) {
    return createLocalDbClient() as unknown as SupabaseClient;
  }
  admin ??= createClient(required(env.supabaseUrl, "NEXT_PUBLIC_SUPABASE_URL"), required(env.supabaseService, "SUPABASE_SECRET_KEY or SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return admin;
}

export async function verifyPassword(email: string, password: string): Promise<boolean> {
  if (!env.supabaseUrl || !env.supabaseAnon) {
    return verifyLocalPassword(email, password);
  }
  const check = createClient(env.supabaseUrl, env.supabaseAnon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await check.auth.signInWithPassword({ email, password });
  await check.auth.signOut({ scope: "local" }).catch(() => {});
  return !error;
}

/** Throw on a Supabase error, return data. */
export function must<T = any>(r: { data: unknown; error: { message: string; code?: string } | null }, what = "query"): T {
  if (r.error) {
    const e = new Error(`${what}: ${r.error.message}`) as Error & { code?: string };
    e.code = r.error.code;
    throw e;
  }
  return r.data as T;
}

export const isUniqueViolation = (e: unknown) => (e as { code?: string })?.code === "23505";
