import Link from "next/link";
import { notFound } from "next/navigation";
import type { AdminRunResultItem } from "@/app/actions/admin";
import { AdminPayInForm, KycReview, type EligibleAdminPayInUser } from "@/components/app/AdminButtons";
import { Alert, Badge, Empty, PageHeader, Panel, statusLabel, statusTone, Td, Th } from "@/components/ui";
import { formatBps, formatMoney } from "@/lib/core/money";
import { audit } from "@/lib/server/audit";
import { requireAdmin } from "@/lib/server/auth";
import { getBeneficiaries, getMain, getRules, getWallets } from "@/lib/server/queries";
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

  const [main, wallets, bens, rules, { data: va }, { data: kyc }, { data: runs }, { data: tx }, { data: logs }] = await Promise.all([
    getMain(u),
    getWallets(id),
    getBeneficiaries(id),
    getRules(id),
    db().from("virtual_accounts").select("account_number, account_name, bank_name, provider, created_at").eq("user_id", id).maybeSingle(),
    db().from("kyc_verifications").select("*").eq("user_id", id).order("created_at", { ascending: false }).limit(10),
    db().from("split_runs").select("*").eq("user_id", id).order("created_at", { ascending: false }).limit(10),
    db().from("transfers").select("*").eq("user_id", id).order("created_at", { ascending: false }).limit(15),
    db().from("audit_log").select("*").eq("user_id", id).order("created_at", { ascending: false }).limit(15),
  ]);

  const wMap = new Map(wallets.map((w) => [w.id, w]));
  const bMap = new Map(bens.map((b) => [b.id, b]));

  const eligibleUser: EligibleAdminPayInUser | null = u.kyc_status === "approved" && va
    ? {
        id: u.id,
        name: `${u.first_name} ${u.last_name}`.trim() || u.email,
        email: u.email,
        currency: u.currency,
        payCycleMode: u.pay_cycle_mode,
        accountNumber: va.account_number as string,
        bankName: va.bank_name as string,
        rules: rules.filter((r) => r.active).map((r) => ({
          id: r.id,
          name: r.name,
          destLabel: r.dest_type === "wallet" ? (wMap.get(r.wallet_id ?? "")?.name ?? "Wallet") : (bMap.get(r.beneficiary_id ?? "")?.name ?? "Beneficiary"),
          method: r.method,
          value: Number(r.value),
          priority: Number(r.priority),
        })),
      }
    : null;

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
        <Panel title="Salary Account">
          {va ? (
            <dl className="divide-y divide-ink-50 text-sm">
              <div className="flex justify-between px-4 py-3"><dt className="text-ink-600">Bank</dt><dd className="font-medium">{va.bank_name}</dd></div>
              <div className="flex justify-between px-4 py-3"><dt className="text-ink-600">Account number</dt><dd className="font-mono font-medium">{va.account_number}</dd></div>
              <div className="flex justify-between px-4 py-3"><dt className="text-ink-600">Account name</dt><dd>{va.account_name}</dd></div>
              <div className="flex justify-between px-4 py-3"><dt className="text-ink-600">Provider / Pay cycle</dt><dd><Badge>{va.provider}</Badge> · {u.pay_cycle_mode === "fixed_day" ? `Day ${u.payday_day}` : "Each pay-in"}</dd></div>
            </dl>
          ) : (
            <Empty title="No virtual salary account yet" body="Account is provisioned once the user completes verification or clicks Create my salary account." />
          )}
        </Panel>

        <Panel title="Initiate Test Pay-In (FR-32)">
          {eligibleUser ? (
            <AdminPayInForm users={[eligibleUser]} lockedUserId={u.id} />
          ) : (
            <div className="p-4">
              <Alert tone="warning">
                {u.kyc_status !== "approved"
                  ? "KYC approval is required before an admin can initiate a test pay-in for this user."
                  : "This user does not have a provisioned virtual salary account yet."}
              </Alert>
            </div>
          )}
        </Panel>

        <Panel title={`Wallets (${wallets.length})`}>
          {!wallets.length ? <Empty title="No wallets" /> : (
            <table className="w-full"><thead><tr><Th>Name</Th><Th>Category</Th><Th>Balance</Th><Th>Target</Th></tr></thead>
              <tbody>{wallets.map((w) => (
                <tr key={w.id} className="border-t border-ink-50"><Td>{w.name}</Td><Td>{w.category}</Td><Td className="font-medium">{formatMoney(w.balance, u.currency)}</Td><Td>{w.target_minor ? formatMoney(Number(w.target_minor), u.currency) : "—"}</Td></tr>
              ))}</tbody></table>
          )}
        </Panel>

        <Panel title={`Beneficiaries (${bens.length})`}>
          {!bens.length ? <Empty title="No beneficiaries" /> : (
            <table className="w-full"><thead><tr><Th>Label</Th><Th>Bank</Th><Th>Account</Th><Th>Category</Th></tr></thead>
              <tbody>{bens.map((b) => (
                <tr key={b.id} className="border-t border-ink-50"><Td>{b.name}<span className="block text-xs text-ink-600">{b.account_name}</span></Td><Td>{b.bank_name}</Td><Td className="font-mono text-xs">******{b.account_number.slice(-4)}</Td><Td><Badge>{b.category}</Badge></Td></tr>
              ))}</tbody></table>
          )}
        </Panel>

        <Panel title={`Split Rules (${rules.length})`} className="lg:col-span-2">
          {!rules.length ? <Empty title="No split rules configured" /> : (
            <table className="w-full"><thead><tr><Th>Priority</Th><Th>Rule</Th><Th>Destination</Th><Th>Method</Th><Th>Value</Th><Th>Status</Th></tr></thead>
              <tbody>{rules.map((r) => {
                const dest = r.dest_type === "wallet" ? `${wMap.get(r.wallet_id ?? "")?.name ?? "Wallet"} (Wallet)` : `${bMap.get(r.beneficiary_id ?? "")?.name ?? "Beneficiary"} (Bank)`;
                const state = r.draft ? "draft" : r.active ? "approved" : "paused";
                return (
                  <tr key={r.id} className="border-t border-ink-50">
                    <Td className="font-medium">P{r.priority}</Td>
                    <Td>{r.name}</Td>
                    <Td>{dest}</Td>
                    <Td>{r.method === "fixed" ? "Fixed" : "Percentage"}</Td>
                    <Td className="font-mono">{r.method === "fixed" ? formatMoney(Number(r.value), u.currency) : formatBps(Number(r.value))}</Td>
                    <Td><Badge tone={r.active ? "success" : "neutral"}>{state === "approved" ? "Active" : statusLabel(state)}</Badge></Td>
                  </tr>
                );
              })}</tbody></table>
          )}
        </Panel>

        <Panel title="Verification attempts">
          <table className="w-full"><thead><tr><Th>Step</Th><Th>Provider</Th><Th>ID</Th><Th>Status</Th><Th>Date</Th></tr></thead>
            <tbody>{(kyc ?? []).map((k) => <tr key={k.id}><Td>{k.step}</Td><Td>{k.provider}</Td><Td>{k.id_type} ****{k.id_last4}</Td><Td><Badge tone={statusTone(k.status)}>{statusLabel(k.status)}</Badge></Td><Td>{new Date(k.created_at).toLocaleString()}</Td></tr>)}</tbody></table>
        </Panel>

        <Panel title="Transfers">
          <table className="w-full"><thead><tr><Th>Reference</Th><Th>Destination</Th><Th>Status</Th><Th>Amount</Th></tr></thead>
            <tbody>{(tx ?? []).map((t) => <tr key={t.id}><Td className="font-mono text-xs">{t.reference}</Td><Td>{t.dest_label}</Td><Td><Badge tone={statusTone(t.status)}>{statusLabel(t.status)}</Badge></Td><Td>{formatMoney(Number(t.amount_minor), u.currency)}</Td></tr>)}</tbody></table>
        </Panel>

        <Panel title="Split runs & breakdown" className="lg:col-span-2">
          {!runs?.length ? <Empty title="No split runs yet" /> : (
            <div className="divide-y divide-ink-100">
              {runs.map((r) => {
                const summary = (r.summary ?? {}) as { results?: AdminRunResultItem[]; remainder?: number; allocated?: number };
                const results = summary.results ?? [];
                return (
                  <div key={r.id} className="p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-3 text-sm">
                        <Badge tone={statusTone(r.status)}>{statusLabel(r.status)}</Badge>
                        <span className="font-medium">Trigger: {r.trigger}</span>
                        <span>Base: {formatMoney(Number(r.base_minor), u.currency)}</span>
                        {typeof summary.allocated === "number" && <span className="text-ink-600">Allocated: {formatMoney(summary.allocated, u.currency)}</span>}
                        {typeof summary.remainder === "number" && <span className="text-ink-600">Unallocated: {formatMoney(summary.remainder, u.currency)}</span>}
                      </div>
                      <span className="text-xs text-ink-600">{new Date(r.created_at).toLocaleString()}</span>
                    </div>
                    {!!results.length && (
                      <table className="mt-3 w-full rounded-lg border border-ink-100 text-xs">
                        <thead className="bg-ink-50">
                          <tr><Th>Priority</Th><Th>Rule</Th><Th>Destination</Th><Th>Requested</Th><Th>Executed</Th><Th>Outcome</Th></tr>
                        </thead>
                        <tbody>
                          {results.map((item, idx) => (
                            <tr key={`${r.id}-${idx}`} className="border-t border-ink-50">
                              <Td>P{item.priority ?? "—"}</Td>
                              <Td>{item.name}</Td>
                              <Td>{item.dest}</Td>
                              <Td>{typeof item.requested === "number" ? formatMoney(item.requested, u.currency) : "—"}</Td>
                              <Td>{formatMoney(Number(item.amount), u.currency)}</Td>
                              <Td><Badge tone={statusTone(item.status)}>{item.reason ?? statusLabel(item.status)}</Badge></Td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Panel>

        <Panel title="Audit log" className="lg:col-span-2">
          <ul className="divide-y divide-ink-50">{(logs ?? []).map((l) => <li key={l.id} className="flex justify-between px-4 py-2 text-sm"><span>{l.action}</span><span className="text-ink-600">{new Date(l.created_at).toLocaleString()}</span></li>)}</ul>
        </Panel>
      </div>
      <p className="mt-4 text-sm"><Link href="/admin/users" className="text-brand-500">← Back to users</Link></p>
    </div>
  );
}
