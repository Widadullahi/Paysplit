import { ChevronRight, Share } from "lucide-react";
import Link from "next/link";
import { CashFlowChart, PartitionRing } from "@/components/app/Charts";
import { ButtonLink, PageHeader } from "@/components/ui";
import { formatMoney } from "@/lib/core/money";
import { requireUser } from "@/lib/server/auth";
import { getDashboard } from "@/lib/server/queries";
import { db } from "@/lib/server/supabase";

export const metadata = { title: "Analytics" };
export default async function Analytics() {
  const me = await requireUser();
  const d = await getDashboard(me);
  const { data: tx } = await db().from("transfers").select("status, amount_minor").eq("user_id", me.id);
  const all = tx ?? [];
  const ok = all.filter((t) => t.status === "success");
  const failed = all.filter((t) => t.status === "failed").length;
  const inflow = d.flow.reduce((s, b) => s + b.inflow, 0);
  const distributed = ok.reduce((s, t) => s + Number(t.amount_minor), 0);
  const targets = d.wallets.filter((w) => w.target_minor);
  const hit = targets.filter((w) => w.balance >= (w.target_minor ?? 0)).length;
  const cards = [
    ["Total Confirmed Inflow", formatMoney(inflow, me.currency), `Last ${d.flow.length} months`],
    ["Total Funds Distributed", formatMoney(distributed, me.currency), inflow ? `${Math.round((distributed / inflow) * 100)}% of inflow` : "—"],
    ["Rule Execution Success", all.length ? `${Math.round((ok.length / all.length) * 100)}%` : "—", `${failed} failed · ${ok.length} settled`],
    ["Wallet Target Attainment", targets.length ? `${Math.round((hit / targets.length) * 100)}%` : "—", `${hit} of ${targets.length} targets met`],
  ];
  return (
    <div className="pt-6">
      <PageHeader title="Analytics" crumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Analytics" }]} action={<ButtonLink href="/api/export/statement" prefetch={false} variant="ghost"><Share size={16} />Export</ButtonLink>} />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {cards.map(([t, v, s]) => <div key={t} className="card-glow rounded-2xl p-5"><p className="flex justify-between">{t}<ChevronRight size={18} /></p><p className="mt-6 text-3xl font-medium">{v}</p><p className="mt-2 text-sm text-ink-700">{s}</p></div>)}
      </div>
      <section className="mt-4 grid gap-4 rounded-[20px] bg-white elev-1 p-4 lg:grid-cols-[1fr_420px]">
        <div><h2>Salary Allocation & Split Cash Flow</h2><div className="mt-4"><CashFlowChart data={d.flow} currency={me.currency} /></div></div>
        <div className="rounded-2xl bg-[#F6F7F9] p-2">
          <div className="flex justify-between px-3 py-2"><h2 className="text-lg">Salary Partition</h2><Link href="/split-rules" className="text-brand-500">Edit rules</Link></div>
          <div className="rounded-xl border border-ink-100 bg-white p-4">
            {d.base ? <PartitionRing remaining={d.remaining} base={d.base} currency={me.currency} label="Spend Account Remainder" /> : <p className="py-16 text-center text-sm text-ink-600">Set your salary to see your partition.</p>}
            <div className="mt-4 grid grid-cols-2 gap-4 text-sm"><p className="border-l-4 border-brand-500 pl-3"><b className="block text-lg font-medium">{formatMoney(d.toWallets, me.currency)}</b>Savings wallets</p><p className="border-l-4 border-black pl-3"><b className="block text-lg font-medium">{formatMoney(d.toBens, me.currency)}</b>Transfers & bills</p></div>
          </div>
        </div>
      </section>
    </div>
  );
}
