import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db, must, supabaseServer } from "./supabase";
import type { Profile } from "./types";
import { ensureLedgerAccounts } from "./ledger";

/** Verified (JWT checked by Supabase) user id, or null. */
export const currentUserId = cache(async (): Promise<string | null> => {
  const sb = await supabaseServer();
  const { data } = await sb.auth.getUser();
  return data.user?.id ?? null;
});

export const getProfile = cache(async (userId: string): Promise<Profile> => {
  let p = must(await db().from("profiles").select("*").eq("id", userId).maybeSingle(), "profile") as Profile | null;
  if (!p) {
    // fallback if the auth trigger did not run (e.g. local dev)
    const sb = await supabaseServer();
    const { data } = await sb.auth.getUser();
    const meta = data.user?.user_metadata ?? {};
    p = must(await db().from("profiles").upsert({ id: userId, email: data.user?.email ?? "", first_name: meta.first_name ?? "", last_name: meta.last_name ?? "" }).select("*").single(), "profile create") as Profile;
  }
  await ensureLedgerAccounts(userId, p.currency);
  return p;
});

export async function requireUser(): Promise<Profile> {
  const id = await currentUserId();
  if (!id) redirect("/login");
  return getProfile(id);
}
export async function requireAdmin(): Promise<Profile> {
  const p = await requireUser();
  if (p.role !== "admin") redirect("/dashboard");
  return p;
}
