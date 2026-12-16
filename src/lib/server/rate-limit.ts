import "server-only";
import { headers } from "next/headers";
import { db } from "./supabase";

export async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}
/** Postgres-backed fixed window limiter (works across serverless instances). Fails open if the DB is unreachable. */
export async function rateLimit(key: string, max: number, windowSeconds: number): Promise<boolean> {
  const { data, error } = await db().rpc("hit_rate_limit", { p_key: key, p_window_seconds: windowSeconds, p_max: max });
  if (error) return true;
  return data === true;
}
