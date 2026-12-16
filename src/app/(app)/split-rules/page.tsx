import Link from "next/link";
import { redirect } from "next/navigation";
import { AddRuleButton, EditPaydayButton, PreviewSplitButton, RuleActions, type Preset } from "@/components/app/RuleForm";
import { Alert, Badge, cx, Empty, PageHeader, Td, Th } from "@/components/ui";
import { MEmpty } from "@/components/mobile/Mobile";
import { ArrowRight2 } from "iconsax-reactjs";
import { nextRunDate } from "@/lib/core/cycle";
import { formatBps, formatMoney } from "@/lib/core/money";
import { requireUser } from "@/lib/server/auth";
import { db } from "@/lib/server/supabase";
import { getBeneficiaries, getMain, getRules, getWallets, projectRule } from "@/lib/server/queries";

export const metadata = { title: "Split Rules" };
const COLORS = ["#33A7F5", "#33F5F1", "#121212", "#0C466D", "#0F3795", "#5CB9F7", "#8B3DFF", "#FF9538"];

export default async function RulesPage({ searchParams }: { searchParams: Promise<{ filter?: string; q?: string; newRule?: string }> }) {
  const sp = await searchParams;
  const me = await requireUser();
  const [rules, wallets, bens, main, payIns] = await Promise.all([getRules(me.id), getWallets(me.id), getBeneficiaries(me.id), getMain(me),
    db().from("pay_ins").select("id", { count: "exact", head: true }).eq("user_id", me.id)]);
  const hasPayIn = (payIns.count ?? 0) > 0;
  const kycOk = me.kyc_status === "approved";
  const nextDate = nextRunDate(new Date(), me.timezone, me.payday_day).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const [pt, pid] = (sp.newRule ?? "").split(":");
  const preset: Preset | undefined = (pt === "wallet" || pt === "beneficiary") && pid ? { destType: pt, destId: pid } : undefined;
  if (preset) {
    const existing = rules.find((r) => (preset.destType === "wallet" ? r.wallet_id === preset.destId : r.beneficiary_id === preset.destId));
    if (existing) redirect(`/split-rules/${existing.id}`);
  }
  const ccy = me.currency;
  const base = me.monthly_salary_minor || main.heldMinor;
  const active = rules.filter((r) => r.active);
  const destName = (r: (typeof rules)[number]) => r.dest_type === "wallet" ? `${wallets.find((w) => w.id === r.wallet_id)?.name ?? "Archived wallet"} (wallet)` : (() => { const b = bens.find((x) => x.id === r.beneficiary_id); return b ? `${b.name} (${b.bank_name})` : "Removed beneficiary"; })();
  const allocations = active.map((r, i) => ({ r, amt: projectRule(r, base), color: COLORS[i % COLORS.length] }));
  const total = allocations.reduce((s, a) => s + a.amt, 0);
  const pct = base ? Math.min(100, Math.round((total / base) * 100)) : 0;
  const q = (sp.q ?? "").toLowerCase();
  const shown = rules.filter((r) => (sp.filter === "active" ? r.active : sp.filter === "paused" ? !r.active && !r.draft : sp.filter === "draft" ? r.draft : true) && (!q || r.name.toLowerCase().includes(q) || destName(r).toLowerCase().includes(q)));
  const ruleByWallet = new Map(rules.filter((r) => r.wallet_id).map((r) => [r.wallet_id!, r]));
  const ruleByBen = new Map(rules.filter((r) => r.beneficiary_id).map((r) => [r.beneficiary_id!, r]));
  const wOpts = wallets.map((w) => {
    const er = ruleByWallet.get(w.id);
    return { id: w.id, label: `${w.name} (current bal: ${formatMoney(w.balance, ccy)})`, name: w.name, color: w.color, existingRuleId: er?.id, existingRuleName: er?.name };
  });
  const bOpts = bens.map((b) => {
    const er = ruleByBen.get(b.id);
    return { id: b.id, label: `${b.name} · ${b.bank_name} ****${b.account_number.slice(-4)}`, name: b.name, sub: b.bank_name, existingRuleId: er?.id, existingRuleName: er?.name };
  });
  const nextPriority = Math.min(10, Math.max(0, ...rules.map((r) => r.priority)) + 1);
  const tab = (k: string, l: string) => <Link href={k === "all" ? "/split-rules" : `/split-rules?filter=${k}`} aria-current={(sp.filter ?? "all") === k ? "true" : undefined} className={cx("rounded-lg px-3 py-1.5", (sp.filter ?? "all") === k ? "bg-white shadow-sm" : "text-ink-700")}>{l}</Link>;

  const mf = sp.filter === "active" || sp.filter === "paused" || sp.filter === "draft" ? sp.filter : "all";
  const stat = (k: string, v: string, tone?: string) => <div className="flex min-w-0 flex-col gap-5 rounded-[12px] bg-white px-[10px] py-[7px] font-medium"><p className="truncate text-[10px] text-[#555653]">{k}</p><p className={cx("truncate text-[20px]", tone ?? "text-[#171918]")}>{v}</p></div>;
  const destShort = (r: (typeof rules)[number]) => r.dest_type === "wallet" ? (wallets.find((w) => w.id === r.wallet_id)?.name ?? "Archived wallet") : (bens.find((x) => x.id === r.beneficiary_id)?.name ?? "Removed beneficiary");
  return (
    <>
    {/* phone: Figma Split Rules 6334:11769 */}
    <div className="-mx-4 min-h-dvh bg-[#F6F7F9] pb-32 md:hidden">
      <header className="bg-white pb-[17px] pt-[11px] text-center"><h1 className="text-[16px] font-medium text-[#171918]">Split Rules</h1></header>
      <section aria-label="Allocation summary" className="mx-4 mt-[10px] flex flex-col gap-[10px] overflow-hidden rounded-[20px] border border-[#d6edfd80] px-[10px] py-4" style={{ backgroundImage: "linear-gradient(180deg, #eaf6ff 0%, rgba(234,246,255,0) 100%), linear-gradient(#fff, #fff)" }}>
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between text-[14px]"><span className="text-[#696969]">Allocation Progress</span><span className="font-medium text-[#121212]">{pct}% of Salary</span></div>
            <div className="flex h-[26px] w-full overflow-hidden rounded-[8px] bg-[#ecececab]" role="img" aria-label={`${pct}% of salary allocated`}>
              {allocations.map((a) => <span key={a.r.id} className="hatch-figma h-full" style={{ width: `${base ? (a.amt / base) * 100 : 0}%`, backgroundColor: a.color }} />)}
            </div>
          </div>
          <ul className="flex flex-wrap gap-x-[10px] gap-y-[10px]">
            {allocations.map((a) => <li key={a.r.id} className="flex items-center gap-1 text-[12px] text-[#171918]"><i className="size-[10px] rounded-full" style={{ background: a.color }} />{a.r.name}</li>)}
            <li className="flex basis-full items-center gap-1 text-[12px] text-[#171918]"><i className="size-[10px] rounded-full bg-[#d7d7d7]" />Spend Balance</li>
          </ul>
        </div>
        <div className="grid grid-cols-2 gap-x-[6px] gap-y-1 rounded-[20px] bg-[#ebf6fe] p-[6px]">
          {stat("Monthly Salary Baseline", base ? formatMoney(base, ccy) : "Not set")}
          {stat("Spend Account Remainder", formatMoney(Math.max(0, base - total), ccy), "text-[#0f9523]")}
          {stat("Total Allocated", formatMoney(total, ccy))}
          {stat("Total Unallocated", formatMoney(Math.max(0, base - total), ccy))}
        </div>
        {!base && <Link href="/settings/profile" className="text-center text-[13px] text-[#33a7f5] underline">Set your monthly salary</Link>}
      </section>
      <section aria-label="Salary rules" className="mx-4 mt-[30px] flex flex-col gap-4">
        <div className="flex flex-col gap-3">
          <h2 className="text-[14px] font-medium text-[#171918]">Salary Rules</h2>
          <div className="flex items-center justify-between gap-2">
            <nav aria-label="Filter rules" className="flex h-10 items-center overflow-hidden rounded-[12px] border border-[#e4e4e4] bg-[#e4e4e445] p-[2px]">
              {([["all", "All", "/split-rules"], ["active", "Active", "/split-rules?filter=active"], ["paused", "Paused", "/split-rules?filter=paused"], ["draft", "Draft", "/split-rules?filter=draft"]] as const).map(([k, l, h]) => (
                <Link key={k} href={h} aria-current={mf === k ? "page" : undefined} className={cx("flex h-full items-center rounded-[10px] px-2 text-[14px] text-black", mf === k && "bg-white")}>{l}</Link>
              ))}
            </nav>
            <AddRuleButton phone key={`m-${sp.newRule ?? "add"}`} wallets={wOpts} beneficiaries={bOpts} nextPriority={nextPriority} currency={ccy} preset={preset} kycApproved={kycOk} />
          </div>
        </div>
        {shown.length > 0 && (
          <ul className="flex flex-col gap-3">
            {shown.map((r) => (
              <li key={r.id}>
                <Link href={`/split-rules/${r.id}`} className="flex h-[68px] items-center justify-between gap-2 rounded-[12px] bg-white px-[10px]">
                  <span className="flex min-w-0 flex-1 items-center justify-between gap-2">
                    <span className="flex min-w-0 flex-col gap-1"><span className="truncate text-[14px] font-medium text-[#171918]">{r.name}</span><span className="truncate text-[12px] text-[#9e9e9e]">{destShort(r)}</span></span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <span className={cx("flex h-[21px] items-center rounded-[20px] px-[6px] text-[12px] font-medium leading-[1.4]", r.active && !r.draft ? "bg-[#eef5f0] text-[#589e67]" : "bg-[#f4f4f4] text-[#727272]")}>{r.method === "fixed" ? "Fixed Amount" : "Percentage"}</span>
                      {(r.draft || !r.active || !kycOk) && <span className="text-[11px] text-[#9e9e9e]">{r.draft ? "Draft" : r.active ? "Starts after KYC" : "Paused"}</span>}
                    </span>
                  </span>
                  <ArrowRight2 size={18} color="#e5e5e5" className="shrink-0" />
                </Link>
              </li>
            ))}
          </ul>
        )}
        {shown.length === 0 && <MEmpty title={rules.length ? "No rules match" : "No Split Rule Yet"} body={rules.length ? undefined : "Create a rule to send part of every pay-in to a wallet or a person."} />}
      </section>
    </div>
    <div className="pt-6 max-md:hidden">
      <PageHeader title="Split Rules" crumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Split Rules" }]} action={<div className="flex flex-wrap gap-3"><PreviewSplitButton currency={ccy} baseline={base} rules={rules.map((r) => ({ id: r.id, name: r.name, dest: destName(r), priority: r.priority, method: r.method, value: Number(r.value), active: r.active, draft: r.draft }))} /><AddRuleButton key={sp.newRule ?? "add"} wallets={wOpts} beneficiaries={bOpts} nextPriority={nextPriority} currency={ccy} preset={preset} kycApproved={kycOk} /></div>} />
      <div className="rounded-[20px] bg-white elev-1 p-3">
        <section className="card-glow rounded-2xl p-5" aria-label="Allocation summary">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div><p className="text-sm text-ink-800">Monthly Salary Baseline</p><p className="mt-1 text-3xl font-medium">{base ? formatMoney(base, ccy) : <Link href="/settings" className="text-lg text-brand-500 underline">Set your salary</Link>}</p></div>
            <div className="flex flex-wrap gap-x-8 gap-y-3 text-sm">
              <div><p className="text-ink-700">Total Allocated</p><p className="mt-1 text-xl font-medium">{formatMoney(total, ccy)}</p></div>
              <div><p className="text-ink-700">Spend Account Remainder</p><p className="mt-1 text-xl font-medium text-success">{formatMoney(Math.max(0, base - total), ccy)}</p></div>
            </div>
          </div>
          <div className="mt-6 flex justify-between text-sm"><span className="text-ink-700">Allocation Progress: <b className="font-medium text-ink-850">{pct}% of Salary</b></span><span className="text-ink-600">{formatMoney(Math.max(0, base - total), ccy)} unallocated</span></div>
          <div className="mt-2 flex h-5 overflow-hidden rounded-md bg-ink-100" role="img" aria-label={`${pct}% of salary allocated`}>
            {allocations.map((a) => <span key={a.r.id} className="hatch h-full" style={{ width: `${base ? (a.amt / base) * 100 : 0}%`, backgroundColor: a.color }} title={`${a.r.name}: ${formatMoney(a.amt, ccy)}`} />)}
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {allocations.map((a) => <li key={a.r.id} className="flex items-center gap-2"><i className="h-2 w-2 rounded-full" style={{ background: a.color }} />{a.r.name}</li>)}
            <li className="flex items-center gap-2"><i className="h-2 w-2 rounded-full bg-ink-200" />Spend Balance</li>
          </ul>
          {total > base && base > 0 && <div className="mt-4"><Alert tone="warning">Your rules allocate more than your salary baseline. Lower-priority rules will be reduced when income is short.</Alert></div>}
        </section>

        <section className="mt-4 rounded-2xl bg-[#F6F7F9] p-2">
          <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-2">
            <h2 className="text-lg">All Salary Rules</h2>
            <div className="flex min-w-0 max-w-full flex-wrap gap-2">
              <form role="search"><label htmlFor="rq" className="sr-only">Search rules</label><input id="rq" name="q" defaultValue={sp.q} placeholder="Search" className="h-10 w-40 rounded-xl border border-ink-150 bg-white px-3 text-sm" />{sp.filter && <input type="hidden" name="filter" value={sp.filter} />}</form>
              <nav aria-label="Filter rules" className="flex max-w-full overflow-x-auto whitespace-nowrap rounded-xl border border-ink-100 bg-ink-50 p-1 text-sm">{tab("all", "All")}{tab("active", "Active")}{tab("paused", "Paused")}{tab("draft", "Draft")}</nav>
            </div>
          </div>
          <div className="overflow-x-auto rounded-xl border border-ink-100 bg-white">
            {shown.length === 0 ? <Empty title={rules.length ? "No rules match" : "No split rules yet"} body={rules.length ? undefined : "Create a rule to send part of every pay-in to a wallet or a person."} /> : (
              <table className="w-full min-w-[860px]">
                <thead className="border-b border-ink-100"><tr><Th>#</Th><Th>Rule Name</Th><Th>Destination</Th><Th>Method</Th><Th>Status</Th><Th>Date Created</Th><Th>{hasPayIn ? "Allocated This Month" : "Planned per month"}</Th><Th className="text-right">Action</Th></tr></thead>
                <tbody>
                  {shown.map((r) => (
                    <tr key={r.id} className="border-b border-ink-50 last:border-0">
                      <Td className="text-ink-600">{r.priority}</Td><Td>{r.name}</Td><Td>{destName(r)}</Td>
                      <Td>{r.method === "fixed" ? formatMoney(Number(r.value), ccy) : formatBps(Number(r.value))}</Td>
                      <Td>{r.draft ? <Badge>{kycOk ? "Draft" : "Draft · verify to activate"}</Badge> : r.active ? (kycOk ? <Badge tone="success">Active</Badge> : <Badge tone="pending">Ready, starts after verification</Badge>) : <Badge tone="pending">Paused</Badge>}</Td>
                      <Td className="whitespace-nowrap">{new Date(r.created_at).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).replace(",", " |")}</Td>
                      <Td className="font-medium">{r.active || r.draft ? <span className={cx(r.draft && "text-ink-600")}>{formatMoney(projectRule(r, base), ccy)}</span> : "—"}</Td>
                      <Td><RuleActions rule={{ ...r, value: Number(r.value) }} wallets={wOpts} beneficiaries={bOpts} currency={ccy} destLabel={destName(r)} kycApproved={kycOk} /></Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          <p className="px-3 pb-1 pt-3 text-sm text-ink-700">Showing {shown.length} of {rules.length} rules · Rules run in priority order; percentages are of each pay-in, rounded down, remainder stays in your salary account.</p>
        </section>

        <section className="mt-4 flex flex-wrap items-end justify-between gap-4 rounded-2xl bg-[#F6F7F9] p-5" aria-label="Next expected split date">
          <div>
            <h2 className="text-lg text-ink-850">Next expected split date</h2>
            <p className="mt-3 font-[family-name:var(--font-display)] text-3xl font-semibold">{nextDate}</p>
            <p className="mt-1 text-sm text-ink-700">{me.pay_cycle_mode === "fixed_day" ? "Held pay-ins split on this day." : "Splits begin as soon as salary is confirmed. This is your usual payday."}{!kycOk && <> <Link href="/kyc" className="text-brand-500 underline">Complete KYC</Link> so rules can move money.</>}</p>
          </div>
          <EditPaydayButton payday={me.payday_day} cycle={me.pay_cycle_mode} />
        </section>
      </div>
    </div>
    </>
  );
}
