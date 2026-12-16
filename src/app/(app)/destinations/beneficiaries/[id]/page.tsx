import { notFound } from "next/navigation";
import { ArchiveButton } from "@/components/app/BeneficiaryForm";
import { CopyButton } from "@/components/app/SettingsForms";
import { figmaModified, MActivityList, MCard, MDetails, MEmpty, MHeader, MLinkedRule, MSection } from "@/components/mobile/Mobile";
import { BeneficiaryMenu, MCopy } from "@/components/mobile/Menus";
import { Badge, PageHeader } from "@/components/ui";
import { formatBps, formatMoney } from "@/lib/core/money";
import { requireUser } from "@/lib/server/auth";
import { getActivity, getBeneficiaries, getRules } from "@/lib/server/queries";
import { db } from "@/lib/server/supabase";

export const metadata = { title: "Beneficiary" };

/** Beneficiary details (Figma Beneficiaries 6479:14000): total allocated, bank details, linked rule, transfer history. */
export default async function BeneficiaryPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ page?: string }> }) {
  const [{ id }, sp, me] = await Promise.all([params, searchParams, requireUser()]);
  const b = (await getBeneficiaries(me.id)).find((x) => x.id === id);
  if (!b) notFound();
  const [activity, rules, sent] = await Promise.all([
    getActivity(me.id, { beneficiaryId: id, page: Number(sp.page) || 1, pageSize: 20 }),
    getRules(me.id),
    db().from("transfers").select("amount_minor").eq("user_id", me.id).eq("beneficiary_id", id).eq("status", "success"),
  ]);
  const total = (sent.data ?? []).reduce((s, t) => s + Number(t.amount_minor), 0);
  const linked = rules.find((r) => r.beneficiary_id === id && r.active) ?? rules.find((r) => r.beneficiary_id === id);
  const value = linked ? (linked.method === "fixed" ? formatMoney(Number(linked.value), me.currency) : formatBps(Number(linked.value))) : undefined;
  const maskedAcct = `******${b.account_number.slice(-4)}`;
  const details = (
    <MCard className="p-4">
      <p className="text-[12px] text-[#6b6b6b]">Total Allocated</p>
      <p className="font-[family-name:var(--font-greet)] text-[28px] font-bold text-[#171918]">{formatMoney(total, me.currency)}</p>
      <div className="mt-3">
        <MDetails rows={[
          ["Account No", <span key="a" className="inline-flex items-center gap-1 font-mono">{maskedAcct}<CopyButton text={b.account_number} label="account number" /></span>],
          ["Account Name", b.account_name], ["Bank", b.bank_name], ["Category", <Badge key="c">{b.category}</Badge>],
          ...(b.narration ? [["Narration", b.narration] as [string, string]] : []),
        ]} />
      </div>
    </MCard>
  );
  const rule = <MLinkedRule linked={!!linked} value={value} modified={linked ? figmaModified(linked.created_at) : undefined} href={linked ? `/split-rules/${linked.id}` : `/split-rules?newRule=beneficiary:${b.id}`} />;
  return (
    <>
      {/* phone: Figma Beneficiary - Details 6490:15005 */}
      <div className="-mx-4 min-h-dvh bg-[#F6F7F9] px-4 pb-32 md:hidden">
        <MHeader title={b.name} back="/destinations?tab=beneficiaries" className="pb-[31px] pt-[31px]" action={<BeneficiaryMenu id={b.id} name={b.name} />} />
        <div className="flex flex-col gap-5">
          <div className="flex flex-col">
            <div className="flex flex-col gap-3 rounded-t-[16px] border-x border-t border-[#ebf6fe] p-3" style={{ backgroundImage: "linear-gradient(184deg, rgb(234,246,255) 27.517%, rgba(234,246,255,0) 98.923%), linear-gradient(90deg,#fff,#fff)" }}>
              <p className="text-[14px] text-[#171918]">Total Allocated</p>
              <div className="flex flex-col gap-3">
                <p className="whitespace-nowrap font-[family-name:var(--font-greet)] text-[36px] font-bold leading-normal text-[#171918]">{formatMoney(total, me.currency)}</p>
                <p className="text-[12px] font-semibold text-[#555653]">Cumulative Salary Split</p>
              </div>
            </div>
            <div className="flex items-start justify-between gap-2 rounded-b-[16px] border-x border-b border-[#ebf6fe] bg-white px-4 py-2">
              <div className="flex flex-col gap-[10px] py-[10px]">
                <div className="flex items-center gap-[23px]">
                  <div className="flex flex-col gap-[6px]"><p className="text-[12px] text-[#8e8e8e]">Account No</p><p className="font-mono text-[18px] font-medium text-[#171918]">{maskedAcct}</p></div>
                  <MCopy text={b.account_number} label="account number" />
                </div>
                <div className="flex flex-col leading-[1.45]"><p className="text-[12px] text-[#888]">Bank Name:</p><p className="text-[14px] text-black">{b.bank_name}</p></div>
              </div>
              <span className="shrink-0 rounded-[8px] border border-[#e4e4e4] bg-[#f9f9f9] px-3 py-[5px] text-[14px] text-black">{b.category}</span>
            </div>
          </div>
          {rule}
          <MSection title="Transfer History"><MActivityList inCard rows={activity.rows} currency={me.currency} empty={<MEmpty title="No Transfer Yet" />} /></MSection>
        </div>
      </div>
      <div className="pt-6 max-md:hidden">
        <PageHeader title={b.name} crumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Destinations", href: "/destinations?tab=beneficiaries" }, { label: b.name }]} action={<ArchiveButton id={b.id} kind="beneficiary" label={b.name} />} />
        <div className="grid gap-4 lg:grid-cols-[420px_1fr]">
          <div className="flex flex-col gap-4">{details}{rule}</div>
          <MCard className="py-2"><h2 className="px-4 py-2 text-[16px] font-medium">Transfer History</h2><MActivityList rows={activity.rows} currency={me.currency} empty={<MEmpty title="No Transfer Yet" />} /></MCard>
        </div>
      </div>
    </>
  );
}
