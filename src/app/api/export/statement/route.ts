import { currentUserId, getProfile } from "@/lib/server/auth";
import { audit } from "@/lib/server/audit";
import { buildStatementPdf } from "@/lib/server/pdf";
import { db } from "@/lib/server/supabase";
export const dynamic = "force-dynamic";

const csv = (v: unknown) => { const s = String(v ?? ""); return /[",\n]/.test(s) || /^[=+\-@]/.test(s) ? `"${s.replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"` : s; };

export async function GET(req: Request) {
  const uid = await currentUserId();
  if (!uid) return new Response("unauthorized", { status: 401 });
  const me = await getProfile(uid);
  const url = new URL(req.url);
  const format = url.searchParams.get("format") === "pdf" ? "pdf" : "csv";
  const from = url.searchParams.get("from") ?? "1970-01-01";
  const to = url.searchParams.get("to") ?? new Date(Date.now() + 864e5).toISOString();
  const [{ data: tx }, { data: pi }] = await Promise.all([
    db().from("transfers").select("*").eq("user_id", uid).gte("created_at", from).lte("created_at", to).order("created_at"),
    db().from("pay_ins").select("*").eq("user_id", uid).gte("received_at", from).lte("received_at", to).order("received_at"),
  ]);
  const items = [
    ...(pi ?? []).map((p) => ({
      date: String(p.received_at),
      reference: String(p.provider_ref),
      description: `Income: ${p.source}`,
      category: "Salary",
      status: "success",
      amountMinor: Number(p.amount_minor),
    })),
    ...(tx ?? []).map((t) => ({
      date: String(t.created_at),
      reference: String(t.reference),
      description: String(t.dest_label),
      category: String(t.category),
      status: String(t.status),
      amountMinor: -Number(t.amount_minor),
    })),
  ].sort((a, b) => a.date.localeCompare(b.date));

  await audit(uid, "export.statement", "user", uid, { from, to, format });
  const stamp = new Date().toISOString().slice(0, 10);

  if (format === "pdf") {
    const pdfBytes = buildStatementPdf({
      holderName: `${me.first_name} ${me.last_name}`.trim() || me.email,
      email: me.email,
      currency: me.currency,
      from,
      to,
      generatedAt: new Date().toISOString(),
      rows: items,
    });
    return new Response(pdfBytes as unknown as BodyInit, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="paysplit-statement-${stamp}.pdf"`,
      },
    });
  }

  const rows = items.map((r) => [r.date, r.reference, r.description, r.category, r.status, (r.amountMinor / 100).toFixed(2)]);
  const body = [["date", "reference", "description", "category", "status", `amount_${me.currency}`], ...rows].map((r) => r.map(csv).join(",")).join("\n");
  return new Response(body, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="paysplit-statement-${stamp}.csv"` } });
}
