import "server-only";
import { headers } from "next/headers";
import { db } from "./supabase";
import { log } from "./logger";

export async function audit(userId: string | null, action: string, entity?: string, entityId?: string, meta: Record<string, unknown> = {}) {
  let ip: string | null = null;
  try { ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null; } catch { /* outside a request */ }
  const { error } = await db().from("audit_log").insert({ user_id: userId, action, entity, entity_id: entityId, meta, ip });
  if (error) log.error("audit.write_failed", { action, error: error.message });
}
