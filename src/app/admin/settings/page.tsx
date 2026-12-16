import Link from "next/link";
import { AdminProfileForm, ResolveIssue, RunScheduler } from "@/components/app/AdminButtons";
import { ChangePasswordForm } from "@/components/app/SettingsForms";
import { Badge, Empty, PageHeader, Panel, Td, Th } from "@/components/ui";
import { formatMoney } from "@/lib/core/money";
import { requireAdmin } from "@/lib/server/auth";
import { env } from "@/lib/server/env";
import { db } from "@/lib/server/supabase";

export const metadata = { title: "Admin settings" };
export default async function AdminSettings() {
  const me = await requireAdmin();
  const [{ data: issues }, { data: hooks }, { data: bal }] = await Promise.all([
    db().from("reconciliation_issues").select("*").eq("resolved", false).order("created_at", { ascending: false }).limit(50),
    db().from("webhook_events").select("id, provider, event_type, event_id, processed_at, created_at").order("created_at", { ascending: false }).limit(20),
    db().from("account_balances").select("kind, currency, balance_minor"),
  ]);
  const byKind = new Map<string, number>();
  for (const b of bal ?? []) byKind.set(`${b.kind}:${b.currency}`, (byKind.get(`${b.kind}:${b.currency}`) ?? 0) + Number(b.balance_minor));
  const sum = [...byKind.values()].reduce((s, v) => s + v, 0);
  const emailMode = env.cloudflare.accountId && env.cloudflare.apiToken ? "cloudflare" : env.zeptomail.token ? "zeptomail" : "log only";
  return (
    <div className="pt-6">
      <PageHeader title="Settings & Ledger Health" crumbs={[{ label: "Overview", href: "/admin" }, { label: "Settings" }]} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Admin Profile">
          <AdminProfileForm firstName={me.first_name} lastName={me.last_name} email={me.email} phone={me.phone} />
        </Panel>
        <Panel title="Admin Password" action={<Link href="/forgot-password" className="text-xs text-brand-500 hover:underline">Reset via email</Link>}>
          <div className="p-4">
            <ChangePasswordForm />
          </div>
        </Panel>
        <Panel title="Integrations">
          <dl className="divide-y divide-ink-50 text-sm">
            {[["Payments (NG)", env.paymentsProvider], ["KYC", env.kycProvider], ["Email", emailMode], ["Sandbox tools", env.sandboxTools ? "on" : "off"], ["Cron secret", env.cronSecret ? "set" : "missing"]].map(([k, v]) => (
              <div key={k} className="flex justify-between px-4 py-3"><dt>{k}</dt><dd><Badge tone={v === "mock" || v === "log only" || v === "missing" ? "pending" : "success"}>{v}</Badge></dd></div>
            ))}
          </dl>
        </Panel>
        <Panel title="Ledger trial balance">
          <dl className="divide-y divide-ink-50 text-sm">
            {[...byKind.entries()].map(([k, v]) => <div key={k} className="flex justify-between px-4 py-3"><dt>{k}</dt><dd>{formatMoney(v)}</dd></div>)}
            <div className="flex justify-between px-4 py-3 font-medium"><dt>Sum of all accounts (must be 0)</dt><dd><Badge tone={sum === 0 ? "success" : "failed"}>{formatMoney(sum)}</Badge></dd></div>
          </dl>
        </Panel>
        <Panel title="Scheduler" className="lg:col-span-2"><div className="p-4"><p className="mb-3 text-sm text-ink-700">Runs pay-cycle splits, releases held pay-ins, retries failed transfers and reconciles with the provider. Normally triggered every 15 minutes by Cloudflare Cron Triggers.</p><RunScheduler /></div></Panel>
        <Panel title={`Open reconciliation issues (${issues?.length ?? 0})`} className="lg:col-span-2">
          {!issues?.length ? <Empty title="No open issues" body="Our books match the provider's records." /> : (
            <table className="w-full"><thead><tr><Th>Kind</Th><Th>Transfer</Th><Th>Detail</Th><Th>Date</Th><Th /></tr></thead>
              <tbody>{issues.map((i) => <tr key={i.id}><Td>{i.kind}</Td><Td className="font-mono text-xs">{i.transfer_id?.slice(0, 8)}</Td><Td className="font-mono text-xs">{JSON.stringify(i.detail)}</Td><Td>{new Date(i.created_at).toLocaleString()}</Td><Td><ResolveIssue id={i.id} /></Td></tr>)}</tbody></table>
          )}
        </Panel>
        <Panel title="Recent webhooks" className="lg:col-span-2">
          {!hooks?.length ? <Empty title="No webhooks received yet" /> : (
            <table className="w-full"><thead><tr><Th>Provider</Th><Th>Type</Th><Th>Event</Th><Th>Processed</Th></tr></thead>
              <tbody>{hooks.map((h) => <tr key={h.id}><Td>{h.provider}</Td><Td>{h.event_type}</Td><Td className="font-mono text-xs">{h.event_id}</Td><Td><Badge tone={h.processed_at ? "success" : "pending"}>{h.processed_at ? "yes" : "pending"}</Badge></Td></tr>)}</tbody></table>
          )}
        </Panel>
      </div>
    </div>
  );
}
