import Link from "next/link";
import { notFound } from "next/navigation";
import { KycReview } from "@/components/app/AdminButtons";
import { Badge, PageHeader, Panel, statusLabel, statusTone, Td, Th } from "@/components/ui";
import { formatMoney } from "@/lib/core/money";
import { audit } from "@/lib/server/audit";
import { requireAdmin } from "@/lib/server/auth";
import { getMain, getWallets } from "@/lib/server/queries";
import { db } from "@/lib/server/supabase";
import type { Profile } from "@/lib/server/types";

export default async function AdminUser({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data } = await db().from("profiles").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const u = data as Profile;
  await audit(admin.id, "admin.view_user", "profile", id);
  const [main, wallets, { data: kyc }, { data: runs }, { data: tx }, { data: logs }] = await Promise.all([
    getMain(u), getWallets(id),
    db().from("kyc_verifications").select("*").eq("user_id", id).order("created_at", { ascending: false }).limit(10),
    db().from("split_runs").select("*").eq("user_id", id).order("created_at", { ascending: false }).limit(10),
    db().from("transfers").select("*").eq("user_id", id).order("created_at", { ascending: false }).limit(15),
    db().from("audit_log").select("*").eq("user_id", id).order("created_at", { ascending: false }).limit(15),
  ]);
  return (
    <div className="pt-6">
      <PageHeader title={`${u.first_name} ${u.last_name}`} crumbs={[{ label: "Overview", href: "/admin" }, { label: "Manage Users", href: "/admin/users" }, { label: u.email }]}
        action={u.kyc_status !== "approved" ? <KycReview userId={u.id} /> : undefined} />
      <div className="grid gap-4 md:grid-cols-4">
        {[["KYC", <Badge key="k" tone={statusTone(u.kyc_status)}>{statusLabel(u.kyc_status)}</Badge>], ["Tier", u.tier], ["Salary account", formatMoney(main.main, u.currency)], ["In wallets", formatMoney(wallets.reduce((s, w) => s + w.balance, 0), u.currency)]].map(([k, v]) => (
          <div key={String(k)} className="card-glow rounded-2xl p-5"><p className="text-sm text-ink-700">{k}</p><p className="mt-3 text-2xl font-medium">{v}</p></div>
        ))}
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel title="Verification attempts">
          <table className="w-full"><thead><tr><Th>Step</Th><Th>Provider</Th><Th>ID</Th><Th>Status</Th><Th>Date</Th></tr></thead>
            <tbody>{(kyc ?? []).map((k) => <tr key={k.id}><Td>{k.step}</Td><Td>{k.provider}</Td><Td>{k.id_type} ****{k.id_last4}</Td><Td><Badge tone={statusTone(k.status)}>{statusLabel(k.status)}</Badge></Td><Td>{new Date(k.created_at).toLocaleString()}</Td></tr>)}</tbody></table>
        </Panel>
        <Panel title="Split runs">
          <table className="w-full"><thead><tr><Th>Trigger</Th><Th>Base</Th><Th>Status</Th><Th>Date</Th></tr></thead>
            <tbody>{(runs ?? []).map((r) => <tr key={r.id}><Td>{r.trigger}</Td><Td>{formatMoney(Number(r.base_minor), u.currency)}</Td><Td><Badge tone={statusTone(r.status)}>{statusLabel(r.status)}</Badge></Td><Td>{new Date(r.created_at).toLocaleString()}</Td></tr>)}</tbody></table>
        </Panel>
        <Panel title="Transfers">
          <table className="w-full"><thead><tr><Th>Reference</Th><Th>Destination</Th><Th>Status</Th><Th>Amount</Th></tr></thead>
            <tbody>{(tx ?? []).map((t) => <tr key={t.id}><Td className="font-mono text-xs">{t.reference}</Td><Td>{t.dest_label}</Td><Td><Badge tone={statusTone(t.status)}>{statusLabel(t.status)}</Badge></Td><Td>{formatMoney(Number(t.amount_minor), u.currency)}</Td></tr>)}</tbody></table>
        </Panel>
        <Panel title="Audit log">
          <ul className="divide-y divide-ink-50">{(logs ?? []).map((l) => <li key={l.id} className="flex justify-between px-4 py-2 text-sm"><span>{l.action}</span><span className="text-ink-600">{new Date(l.created_at).toLocaleString()}</span></li>)}</ul>
        </Panel>
      </div>
      <p className="mt-4 text-sm"><Link href="/admin/users" className="text-brand-500">← Back to users</Link></p>
    </div>
  );
}
