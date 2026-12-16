import { ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight, Search } from "lucide-react";
import Link from "next/link";
import { Badge, cx, Empty, statusLabel, statusTone, Td, Th } from "@/components/ui";
import { formatMoney } from "@/lib/core/money";
import type { ActivityRow } from "@/lib/server/queries";

type Tab = { key: string; label: string };
const fmtDate = (d: string) => new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" }).replace(",", " |");

export function ActivityTable({ title, rows, total, page, pageSize, basePath, params, tabs, showRef = true, currency = "NGN", footer }: {
  title: string; rows: ActivityRow[]; total: number; page: number; pageSize: number; basePath: string;
  params: Record<string, string | undefined>; tabs: Tab[]; showRef?: boolean; currency?: "NGN" | "USD"; footer?: React.ReactNode;
}) {
  const href = (p: Record<string, string | number | undefined>) => {
    const sp = new URLSearchParams();
    Object.entries({ ...params, ...p }).forEach(([k, v]) => v !== undefined && v !== "" && v !== "all" && sp.set(k, String(v)));
    const s = sp.toString(); return s ? `${basePath}?${s}` : basePath;
  };
  const current = params.filter ?? "all";
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <section className="min-w-0 rounded-2xl bg-[#F6F7F9] p-2">
      <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-2">
        <h2 className="text-lg text-ink-850">{title}</h2>
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <form role="search" action={basePath} className="relative">
            {Object.entries(params).filter(([k, v]) => k !== "q" && k !== "page" && v).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-600" />
            <label htmlFor={`q-${title}`} className="sr-only">Search</label>
            <input id={`q-${title}`} name="q" defaultValue={params.q} placeholder="Search" className="h-10 w-40 rounded-xl border border-ink-150 bg-white pl-9 pr-3 text-sm" />
          </form>
          <nav aria-label="Filter" className="flex max-w-full overflow-x-auto whitespace-nowrap rounded-xl border border-ink-100 bg-ink-50 p-1 text-sm">
            {tabs.map((t) => (
              <Link key={t.key} href={href({ filter: t.key, page: undefined })} aria-current={current === t.key ? "true" : undefined}
                className={cx("rounded-lg px-3 py-1.5", current === t.key ? "bg-white shadow-sm text-ink-850" : "text-ink-700 hover:text-ink-850")}>{t.label}</Link>
            ))}
          </nav>
        </div>
      </div>
      <div className="overflow-x-auto rounded-xl border border-ink-100 bg-white">
        {rows.length === 0 ? (
          <Empty title={params.q ? "No matches" : "No activity yet"} body={params.q ? "Try a different search or filter." : "Once income arrives and your rules run, every movement shows here."} />
        ) : (
          <table className="w-full min-w-[760px]">
            <thead className="border-b border-ink-100"><tr>
              {showRef && <Th>Reference</Th>}<Th>Destination</Th><Th>Category</Th><Th>Date</Th><Th>Status</Th><Th>Amount</Th><Th><span className="sr-only">Open</span></Th>
            </tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-ink-50 last:border-0 hover:bg-ink-50/60">
                  {showRef && <Td className="font-mono text-[13px]">{r.reference}</Td>}
                  <Td>
                    <span className="inline-flex items-center gap-2">
                      <span aria-hidden className={cx("grid h-5 w-5 place-items-center rounded-full", r.kind === "in" ? "bg-[#E8F8EC] text-[#1F8A3A]" : r.kind === "wallet" ? "bg-brand-50 text-brand-500" : "bg-[#FFEBEB] text-danger")}>
                        {r.kind === "in" ? <ArrowDownLeft size={12} /> : <ArrowUpRight size={12} />}
                      </span>{r.label}
                    </span>
                  </Td>
                  <Td><Badge>{r.category}</Badge></Td>
                  <Td className="whitespace-nowrap">{fmtDate(r.date)}</Td>
                  <Td><Badge tone={statusTone(r.status)}>{statusLabel(r.status)}</Badge></Td>
                  <Td className={cx("font-medium", r.kind === "in" ? "text-[#1F8A3A]" : r.kind === "wallet" ? "text-brand-500" : "text-danger")}>{formatMoney(r.amount, currency, { sign: r.amount > 0 })}</Td>
                  <Td>{r.href && <Link href={r.href} aria-label={`Details for ${r.reference}`} className="grid h-8 w-8 place-items-center rounded-lg hover:bg-ink-100"><ChevronRight size={18} /></Link>}</Td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 px-3 pb-1 pt-3 text-sm text-ink-700">
        <span>Showing {rows.length} of {total.toLocaleString()} activity entries</span>
        {footer ?? (pages > 1 && (
          <nav aria-label="Pagination" className="flex items-center gap-1">
            <Link aria-label="Previous page" aria-disabled={page <= 1} href={href({ page: Math.max(1, page - 1) })} className={cx("grid h-8 w-8 place-items-center rounded-full", page <= 1 && "pointer-events-none opacity-40")}><ChevronLeft size={16} /></Link>
            {pageList(page, pages).map((p, i) => p === 0 ? <span key={`e${i}`} className="px-1">…</span> : (
              <Link key={p} href={href({ page: p })} aria-current={p === page ? "page" : undefined} className={cx("grid h-8 min-w-8 place-items-center rounded-full px-2", p === page ? "bg-black text-white" : "hover:bg-ink-100")}>{p}</Link>
            ))}
            <Link aria-label="Next page" aria-disabled={page >= pages} href={href({ page: Math.min(pages, page + 1) })} className={cx("grid h-8 w-8 place-items-center rounded-full bg-ink-100", page >= pages && "pointer-events-none opacity-40")}><ChevronRight size={16} /></Link>
          </nav>
        ))}
      </div>
    </section>
  );
}
function pageList(p: number, n: number): number[] {
  if (n <= 7) return Array.from({ length: n }, (_, i) => i + 1);
  const s = new Set([1, 2, 3, p - 1, p, p + 1, n].filter((x) => x >= 1 && x <= n));
  const arr = [...s].sort((a, b) => a - b), out: number[] = [];
  arr.forEach((x, i) => { if (i && x - arr[i - 1] > 1) out.push(0); out.push(x); });
  return out;
}
