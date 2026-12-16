import { currentUserId } from "@/lib/server/auth";
import { audit } from "@/lib/server/audit";
import { db } from "@/lib/server/supabase";
export const dynamic = "force-dynamic";
/** GDPR-style personal data export (JSON). */
export async function GET() {
  const uid = await currentUserId();
  if (!uid) return new Response("unauthorized", { status: 401 });
  const tables = ["wallets", "beneficiaries", "split_rules", "pay_ins", "split_runs", "transfers", "notifications", "kyc_verifications", "audit_log"] as const;
  const out: Record<string, unknown> = { profile: (await db().from("profiles").select("*").eq("id", uid).single()).data };
  for (const t of tables) out[t] = (await db().from(t).select("*").eq("user_id", uid)).data;
  await audit(uid, "export.personal_data", "user", uid);
  return new Response(JSON.stringify(out, null, 2), { headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="paysplit-my-data.json"` } });
}
