import { notFound } from "next/navigation";
import { ActivityTable } from "@/components/app/ActivityTable";
import { ArchiveButton, EditWalletButton } from "@/components/app/BeneficiaryForm";
import { WalletCard } from "@/components/app/WalletCard";
import { PageHeader } from "@/components/ui";
import { figmaModified, MActivityList, MEmpty, MHeader, MLinkedRule, MProgress, MSection } from "@/components/mobile/Mobile";
import { MCarousel } from "@/components/mobile/Carousel";
import { WalletMenu } from "@/components/mobile/Menus";
import { cx } from "@/components/ui";
import { formatBps, formatMoney } from "@/lib/core/money";
import { requireUser } from "@/lib/server/auth";
import { getActivity, getRules, getWalletTotals, getWallets } from "@/lib/server/queries";

export default async function WalletPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ page?: string; q?: string }> }) {
  const [{ id }, sp, me] = await Promise.all([params, searchParams, requireUser()]);
  const wallets = await getWallets(me.id);
  const w = wallets.find((x) => x.id === id);
  if (!w) notFound();
  const [activity, rules, totals] = await Promise.all([getActivity(me.id, { walletId: id, page: Number(sp.page) || 1, q: sp.q }), getRules(me.id), getWalletTotals(w.ledger_account_id)]);
  const pct = w.target_minor ? Math.min(100, Math.round((w.balance / w.target_minor) * 100)) : 0;
  const feeding = rules.filter((r) => r.wallet_id === id);
  const linked = feeding.find((r) => r.active) ?? feeding[0];
  const fmtRule = (r: (typeof rules)[number]) => r.method === "fixed" ? formatMoney(Number(r.value), me.currency) : formatBps(Number(r.value));
  return (
    <>
    {/* phone: Figma Wallet - Details 6453:8588 */}
    <div className="-mx-4 min-h-dvh bg-[#F6F7F9] pb-32 md:hidden">
      <div className="px-4">
        <MHeader title={w.name} back="/destinations" className="pb-[42px] pt-[31px]" action={<WalletMenu wallet={w} currency={me.currency} />} />
      </div>
      <div className="flex flex-col gap-4">
        <MCarousel gap={15}>
          {[
            { t: "Available Balance", v: formatMoney(w.balance, me.currency), s: "Available in Wallet", first: true },
            { t: "Total Allocated", v: formatMoney(totals.allocated, me.currency), s: "Cumulative Salary Split" },
            { t: "Total Moved Back", v: formatMoney(totals.movedBack, me.currency), s: "Transferred to Main Salary" },
          ].map((c) => (
            <div key={c.t} className={cx("flex shrink-0 snap-start flex-col gap-5 rounded-[16px] border border-[#d6edfd] py-4", c.first ? "w-[336px] max-w-[calc(100vw-54px)] px-3" : "w-[297px] max-w-[calc(100vw-80px)] px-[10px]")}
              style={{ backgroundImage: `linear-gradient(174deg, rgb(234,246,255) 81.855%, rgba(234,246,255,0) 107.81%)${c.first ? ", linear-gradient(90deg,#fff,#fff)" : ""}` }}>
              <p className="text-[14px] text-[#171918]">{c.t}</p>
              <div className="flex flex-col gap-3">
                <p className="whitespace-nowrap font-[family-name:var(--font-greet)] text-[36px] font-bold leading-normal text-[#171918]">{c.v}</p>
                <p className={c.first ? "text-[12px] font-semibold text-[#555653]" : "text-[14px] text-[#555653]"}>{c.s}</p>
              </div>
            </div>
          )).concat(
            <div key="goal" className="flex h-[139px] w-[297px] max-w-[calc(100vw-80px)] shrink-0 snap-start flex-col justify-between rounded-[16px] border border-[#d6edfd] px-[10px] py-4" style={{ backgroundImage: "linear-gradient(174deg, rgb(234,246,255) 81.855%, rgba(234,246,255,0) 107.81%)" }}>
              <p className="text-[14px] text-[#171918]">Goal Progress Target</p>
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-[12px]"><span className="font-medium text-[#696969]">{w.target_minor ? `Target: ${formatMoney(w.target_minor, me.currency)}` : "No target set"}</span><span className="font-semibold text-black">{pct}%</span></div>
                <MProgress pct={pct} label={`${w.name} goal progress`} />
              </div>
            </div>,
          )}
        </MCarousel>
        <div className="flex flex-col gap-4 px-4">
          <MLinkedRule linked={!!linked} value={linked ? fmtRule(linked) : undefined} modified={linked ? figmaModified(linked.created_at) : undefined} href={linked ? `/split-rules/${linked.id}` : `/split-rules?newRule=wallet:${w.id}`} />
          <MSection title="Recent Activity" href={`/transactions?filter=wallet`}>
            <MActivityList inCard rows={activity.rows} currency={me.currency} empty={<MEmpty title="No Transaction Yet" />} />
          </MSection>
        </div>
      </div>
    </div>
    <div className="pt-6 max-md:hidden">
      <PageHeader title={w.name} crumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Destinations", href: "/destinations" }, { label: w.name }]}
        action={<div className="flex items-center gap-2"><EditWalletButton wallet={w} /><ArchiveButton id={w.id} kind="wallet" label={w.name} /></div>} />
      <div className="grid gap-4 lg:grid-cols-[420px_1fr]">
        <div className="flex flex-col gap-4">
          <WalletCard w={w} currency={me.currency} />
          <section className="rounded-2xl border border-ink-100 bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-medium">Linked split rule</h2>
              <a href={linked ? `/split-rules/${linked.id}` : `/split-rules?newRule=wallet:${w.id}`} className="text-sm font-medium text-brand-500 hover:underline">
                {linked ? "Reconfigure rule →" : "Create split rule →"}
              </a>
            </div>
            {feeding.length ? <ul className="mt-3 divide-y divide-ink-50">{feeding.map((r) => <li key={r.id} className="flex justify-between py-2 text-sm"><a href={`/split-rules/${r.id}`} className="hover:underline">{r.name}{r.draft ? " (draft)" : !r.active ? " (paused)" : ""}</a><b className="font-medium">{r.method === "fixed" ? formatMoney(Number(r.value), me.currency) : formatBps(Number(r.value))}</b></li>)}</ul>
              : <p className="mt-2 text-sm text-ink-600">No rule sends money here yet.</p>}
          </section>
        </div>
        <ActivityTable title="Wallet Activity" rows={activity.rows} total={activity.total} page={activity.page} pageSize={activity.pageSize} basePath={`/destinations/wallets/${id}`} params={{ q: sp.q }} tabs={[{ key: "all", label: "All" }]} currency={me.currency} />
      </div>
    </div>
    </>
  );
}
