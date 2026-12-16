import { notFound } from "next/navigation";
import { RuleActions } from "@/components/app/RuleForm";
import { MHeader } from "@/components/mobile/Mobile";
import { PageHeader } from "@/components/ui";
import { formatBps, formatMoney } from "@/lib/core/money";
import { requireUser } from "@/lib/server/auth";
import { getBeneficiaries, getMain, getRules, getWallets, projectRule } from "@/lib/server/queries";
import { db } from "@/lib/server/supabase";

export const metadata = { title: "Rule details" };

/** Rule Details (Figma Split Rules 6334:11768): method chip, amount, allocated this month, rule facts, edit/pause/delete. */
export default async function RuleDetails({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, me] = await Promise.all([params, requireUser()]);
  const [rules, wallets, bens, main] = await Promise.all([getRules(me.id), getWallets(me.id), getBeneficiaries(me.id), getMain(me)]);
  const r = rules.find((x) => x.id === id);
  if (!r) notFound();
  const ccy = me.currency;
  const base = me.monthly_salary_minor || main.heldMinor;
  const monthStart = new Date(); monthStart.setUTCDate(1); monthStart.setUTCHours(0, 0, 0, 0);
  const { data: sent } = await db().from("transfers").select("amount_minor").eq("user_id", me.id).eq("rule_id", r.id).eq("status", "success").gte("created_at", monthStart.toISOString());
  const thisMonth = (sent ?? []).reduce((s, t) => s + Number(t.amount_minor), 0);
  const dest = r.dest_type === "wallet" ? `${wallets.find((w) => w.id === r.wallet_id)?.name ?? "Archived wallet"} (wallet)` : (() => { const b = bens.find((x) => x.id === r.beneficiary_id); return b ? `${b.name} (${b.bank_name})` : "Removed beneficiary"; })();
  const kycOk = me.kyc_status === "approved";
  const status = r.draft ? "Draft" : r.active ? (kycOk ? "Active" : "Starts after verification") : "Paused";
  const wOpts = wallets.map((w) => ({ id: w.id, label: `${w.name} (current bal: ${formatMoney(w.balance, ccy)})`, name: w.name, color: w.color }));
  const bOpts = bens.map((b) => ({ id: b.id, label: `${b.name} · ${b.bank_name} ****${b.account_number.slice(-4)}`, name: b.name, sub: b.bank_name }));
  const ruleProps = { rule: { ...r, value: Number(r.value) }, wallets: wOpts, beneficiaries: bOpts, currency: ccy, destLabel: dest, kycApproved: kycOk, deletedHref: "/split-rules" };
  const actions = <RuleActions {...ruleProps} />;
  const destShort = r.dest_type === "wallet" ? (wallets.find((w) => w.id === r.wallet_id)?.name ?? "Archived wallet") : (bens.find((x) => x.id === r.beneficiary_id)?.name ?? "Removed beneficiary");
  const value = r.method === "fixed" ? formatMoney(Number(r.value), ccy) : formatBps(Number(r.value));
  const row = (k: string, v: string) => <div key={k} className="flex items-center justify-between gap-4 text-[14px] leading-normal"><dt className="shrink-0 text-[#8e8e8e]">{k}</dt><dd className="truncate text-right font-medium text-[#171918]">{v}</dd></div>;
  /* Figma Salary Rules- Details 6501:16077 */
  const card = (
    <div className="flex flex-col gap-[10px] rounded-[10px] bg-white p-[10px]">
      <div className="flex flex-col gap-3">
        <span className="w-fit rounded-[8px] border border-[#e4e4e4] bg-[#f9f9f9] px-3 py-[5px] text-[14px] text-black">{r.method === "fixed" ? "Fixed Amount" : "Percentage"}</span>
        <div className="flex flex-wrap items-center gap-[6px]">
          <p className="font-[family-name:var(--font-greet)] text-[30px] font-bold leading-normal text-[#171918]">{formatMoney(thisMonth, ccy)}</p>
          <span className="flex h-[21px] items-center rounded-[20px] bg-[#eef5f0] px-[6px] text-[12px] font-medium leading-[1.4] text-[#589e67]">Allocated this month</span>
        </div>
      </div>
      <hr className="border-[#ececec]" />
      <dl className="flex flex-col gap-3">
        {row("Rule Name", r.name)}
        {row("Destination", destShort)}
        {row("Condition", me.employer ? `Salary from ${me.employer}` : "Every pay-in")}
        {row("Method", value)}
        {status !== "Active" && row("Status", status)}
        {row("Planned per month", formatMoney(projectRule(r, base), ccy))}
      </dl>
    </div>
  );
  return (
    <>
      <div className="-mx-4 min-h-dvh bg-[#F6F7F9] px-4 pb-32 md:hidden">
        <MHeader title="Details" back="/split-rules" className="pb-[17px] pt-[31px]" action={<RuleActions {...ruleProps} kebab />} />
        {card}
      </div>
      <div className="pt-6 max-md:hidden">
        <PageHeader title={r.name} crumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Split Rules", href: "/split-rules" }, { label: r.name }]} action={actions} />
        <div className="max-w-xl">{card}</div>
      </div>
    </>
  );
}
