import { ChevronRight, Eye } from "lucide-react";
import Link from "next/link";
import type { AdminRunResultItem } from "@/app/actions/admin";
import { AdminPayInForm, type EligibleAdminPayInUser } from "@/components/app/AdminButtons";
import { Badge, Empty, Panel, statusLabel, statusTone, Td, Th } from "@/components/ui";
import { formatMoney, type Currency } from "@/lib/core/money";
import { requireAdmin } from "@/lib/server/auth";
import { db } from "@/lib/server/supabase";

export const metadata = { title: "Admin overview" };
export default async function AdminOverview() {
  const me = await requireAdmin();
  const count = async (f?: (q: any) => any) => { let q = db().from("profiles").select("id", { count: "exact", head: true }); if (f) q = f(q); return (await q).count ?? 0; }; // eslint-disable-line @typescript-eslint/no-explicit-any
  const [
    total,
    verified,
    pending,
    { data: users },
    { data: pays },
    { data: paidRows },
    { data: verifiedProfiles },
    { data: vas },
    { data: activeRules },
    { data: allWallets },
    { data: allBens },
    { data: adminPayIns },
  ] = await Promise.all([
    count(),
    count((q) => q.eq("kyc_status", "approved")),
    count((q) => q.in("kyc_status", ["pending", "in_review"])),
    db().from("profiles").select("id, first_name, last_name, email, created_at, kyc_status").order("created_at", { ascending: false }).limit(7),
    db().from("pay_ins").select("id, user_id, amount_minor, provider_ref, status, received_at, profiles(first_name,last_name,email,currency)").order("received_at", { ascending: false }).limit(7),
    db().from("pay_ins").select("amount_minor, user_id"),
    db().from("profiles").select("id, first_name, last_name, email, currency, pay_cycle_mode").eq("kyc_status", "approved").order("created_at", { ascending: false }).limit(100),
    db().from("virtual_accounts").select("user_id, account_number, bank_name"),
    db().from("split_rules").select("id, user_id, name, dest_type, wallet_id, beneficiary_id, method, value, priority").eq("active", true).order("priority").order("created_at"),
    db().from("wallets").select("id, name"),
    db().from("beneficiaries").select("id, name"),
    db().from("pay_ins").select("id, user_id, amount_minor, currency, source, status, received_at, split_run_id, profiles(first_name,last_name,email)").eq("provider", "admin_test").order("received_at", { ascending: false }).limit(10),
  ]);

  const paid = (paidRows ?? []).reduce((s, r) => s + Number(r.amount_minor), 0);
  const payers = new Set((paidRows ?? []).map((r) => r.user_id)).size;
  const unverified = Math.max(0, total - verified);

  const vaByUser = new Map((vas ?? []).map((v) => [v.user_id as string, v as { user_id: string; account_number: string; bank_name: string }]));
  const walletName = new Map((allWallets ?? []).map((w) => [w.id as string, w.name as string]));
  const benName = new Map((allBens ?? []).map((b) => [b.id as string, b.name as string]));

  const eligibleUsers: EligibleAdminPayInUser[] = (verifiedProfiles ?? [])
    .filter((u) => vaByUser.has(u.id as string))
    .map((u) => {
      const va = vaByUser.get(u.id as string)!;
      const rules = (activeRules ?? [])
        .filter((r) => r.user_id === u.id)
        .map((r) => ({
          id: r.id as string,
          name: r.name as string,
          destLabel: r.dest_type === "wallet" ? `${walletName.get(r.wallet_id as string) ?? "Wallet"}` : `${benName.get(r.beneficiary_id as string) ?? "Beneficiary"}`,
          method: r.method as "fixed" | "percent",
          value: Number(r.value),
          priority: Number(r.priority),
        }));
      return {
        id: u.id as string,
        name: `${u.first_name} ${u.last_name}`.trim() || (u.email as string),
        email: u.email as string,
        currency: (u.currency as Currency) ?? "NGN",
        payCycleMode: (u.pay_cycle_mode as "each_payin" | "fixed_day") ?? "each_payin",
        accountNumber: va.account_number,
        bankName: va.bank_name,
        rules,
      };
    });

  const adminRunIds = (adminPayIns ?? []).map((p) => p.split_run_id as string | null).filter((id): id is string => !!id);
  const { data: adminRuns } = adminRunIds.length
    ? await db().from("split_runs").select("id, status, summary").in("id", adminRunIds)
    : { data: [] as { id: string; status: string; summary: unknown }[] };
  const runById = new Map((adminRuns ?? []).map((r) => [r.id, r]));

  const stats = [
    ["Total Users", String(total), "Enrolled users", "/admin/users"],
    ["Verified Users", String(verified), `${total ? Math.round((verified / total) * 100) : 0}% verification rate`, "/admin/users?kyc=approved"],
    ["Unverified Users", String(unverified), `${pending} pending review`, "/admin/users?kyc=in_review"],
    ["Total Confirmed Salary Paid", formatMoney(paid), `paid into ${payers} accounts`, "/admin/settings"],
  ];

  return (
    <div className="pt-8">
      <h1 className="text-3xl sm:text-4xl">Hello, {me.first_name || "Admin"}!</h1>
      <p className="mt-2 text-ink-700">{new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
      <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {stats.map(([t, v, s, h]) => <Link key={t} href={h} className="card-glow rounded-2xl p-5"><span className="flex justify-between">{t}<ChevronRight size={18} /></span><span className="mt-6 block text-3xl font-medium">{v}</span><span className="mt-2 block text-sm text-ink-700">{s}</span></Link>)}
      </div>

      <div className="mt-6 grid gap-4 rounded-[20px] bg-white elev-1 p-3 lg:grid-cols-[440px_1fr]">
        <Panel title="Initiate Test Pay-In (FR-32)">
          <AdminPayInForm users={eligibleUsers} />
        </Panel>
        <Panel title="Admin-Initiated Pay-Ins / Runs">
          {!adminPayIns?.length ? (
            <Empty title="No admin test runs yet" body="Use Initiate Test Pay-In to simulate salary inflow and inspect how active split rules execute." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="border-b border-ink-100">
                  <tr><Th>User</Th><Th>Amount</Th><Th>Split Status</Th><Th>Breakdown</Th><Th>Date</Th><Th><span className="sr-only">Inspect</span></Th></tr>
                </thead>
                <tbody>
                  {adminPayIns.map((p) => {
                    const pr = p.profiles as unknown as { first_name: string; last_name: string; email: string } | null;
                    const run = p.split_run_id ? runById.get(p.split_run_id as string) : undefined;
                    const results = ((run?.summary as { results?: AdminRunResultItem[] } | undefined)?.results) ?? [];
                    const okCount = results.filter((r) => r.status === "success" || r.status === "pending").length;
                    const skipCount = results.filter((r) => r.status === "skipped_insufficient").length;
                    const failCount = results.filter((r) => r.status === "failed").length;
                    const runState = run?.status ?? (p.status === "held" ? "held" : String(p.status));
                    return (
                      <tr key={p.id} className="border-b border-ink-50 last:border-0">
                        <Td>{pr?.first_name} {pr?.last_name}<span className="block text-xs text-ink-600">{p.source}</span></Td>
                        <Td className="font-medium text-brand-500">{formatMoney(Number(p.amount_minor), (p.currency as Currency) ?? "NGN")}</Td>
                        <Td><Badge tone={statusTone(runState)}>{statusLabel(runState)}</Badge></Td>
                        <Td className="text-xs text-ink-700">
                          {results.length
                            ? [
                                okCount ? `${okCount} sent` : null,
                                skipCount ? `${skipCount} skipped` : null,
                                failCount ? `${failCount} failed` : null,
                              ].filter(Boolean).join(", ")
                            : p.status === "held" ? "Held for payday" : "No active rules"}
                        </Td>
                        <Td className="text-xs text-ink-600">{new Date(p.received_at).toLocaleString()}</Td>
                        <Td><Link href={`/admin/users/${p.user_id}`} aria-label={`Inspect ${pr?.email ?? p.user_id}`}><Eye size={18} /></Link></Td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>

      <div className="mt-6 grid gap-4 rounded-[20px] bg-white elev-1 p-3 lg:grid-cols-2">
        <Panel title="Recent Users" action={<Link href="/admin/users" className="text-sm text-brand-500">View Full List</Link>}>
          <table className="w-full"><thead className="border-b border-ink-100"><tr><Th>User</Th><Th>Joined</Th><Th>Verification</Th><Th><span className="sr-only">View</span></Th></tr></thead>
            <tbody>{(users ?? []).map((u) => (
              <tr key={u.id} className="border-b border-ink-50 last:border-0"><Td>{u.first_name} {u.last_name}<span className="block text-xs text-ink-600">{u.email}</span></Td><Td>{new Date(u.created_at).toLocaleDateString("en-GB", { dateStyle: "medium" })}</Td><Td><Badge tone={statusTone(u.kyc_status)}>{statusLabel(u.kyc_status)}</Badge></Td><Td><Link href={`/admin/users/${u.id}`} aria-label={`View ${u.first_name}`}><Eye size={18} /></Link></Td></tr>
            ))}</tbody></table>
        </Panel>
        <Panel title="Recent Salary Payments" action={<Link href="/admin/settings" className="text-sm text-brand-500">View Ledger Health</Link>}>
          <table className="w-full"><thead className="border-b border-ink-100"><tr><Th>User</Th><Th>Pay ID</Th><Th>Status</Th><Th>Amount</Th></tr></thead>
            <tbody>{(pays ?? []).map((p) => { const pr = p.profiles as unknown as { first_name: string; last_name: string; email: string; currency?: Currency } | null; return (
              <tr key={p.id} className="border-b border-ink-50 last:border-0"><Td>{pr?.first_name} {pr?.last_name}<span className="block text-xs text-ink-600">{pr?.email}</span></Td><Td className="font-mono text-xs">{p.provider_ref.slice(0, 16)}</Td><Td><Badge tone={p.status === "split" ? "success" : "pending"}>{p.status === "split" ? "Completed" : statusLabel(p.status)}</Badge></Td><Td className="text-brand-500">{formatMoney(Number(p.amount_minor), pr?.currency ?? "NGN")}</Td></tr>
            ); })}</tbody></table>
        </Panel>
      </div>
    </div>
  );
}
