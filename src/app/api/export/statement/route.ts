import { currentUserId, getProfile } from "@/lib/server/auth";
import { audit } from "@/lib/server/audit";
import { db } from "@/lib/server/supabase";
export const dynamic = "force-dynamic";

const csv = (v: unknown) => { const s = String(v ?? ""); return /[",\n]/.test(s) || /^[=+\-@]/.test(s) ? `"${s.replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"` : s; };

export async function GET(req: Request) {
  const uid = await currentUserId();
  if (!uid) return new Response("unauthorized", { status: 401 });
  const me = await getProfile(uid);
  const url = new URL(req.url);
  const from = url.searchParams.get("from") ?? "1970-01-01";
  const to = url.searchParams.get("to") ?? new Date(Date.now() + 864e5).toISOString();
  const [{ data: tx }, { data: pi }] = await Promise.all([
    db().from("transfers").select("*").eq("user_id", uid).gte("created_at", from).lte("created_at", to).order("created_at"),
    db().from("pay_ins").select("*").eq("user_id", uid).gte("received_at", from).lte("received_at", to).order("received_at"),
  ]);
  const rows = [
    ...(pi ?? []).map((p) => [p.received_at, p.provider_ref, `Income: ${p.source}`, "Salary", "success", (p.amount_minor / 100).toFixed(2)]),
    ...(tx ?? []).map((t) => [t.created_at, t.reference, t.dest_label, t.category, t.status, (-t.amount_minor / 100).toFixed(2)]),
  ].sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  const body = [["date", "reference", "description", "category", "status", `amount_${me.currency}`], ...rows].map((r) => r.map(csv).join(",")).join("\n");
  await audit(uid, "export.statement", "user", uid, { from, to });
  return new Response(body, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="paysplit-statement-${new Date().toISOString().slice(0, 10)}.csv"` } });
}
