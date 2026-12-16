import { ChevronRight } from "lucide-react";
import { Airplane, ArrowRight, Briefcase, Health, Home2, Moneys, Refresh, Send2, Teacher, Wallet, ArrowRight2 } from "iconsax-reactjs";
import Link from "next/link";
import type { ReactNode } from "react";
import { cx, statusLabel } from "@/components/ui";
import type { WalletWithBalance } from "@/lib/server/queries";
import { formatMoney } from "@/lib/core/money";
import type { ActivityRow } from "@/lib/server/queries";

// Phone layouts from the Figma mobile screens (Homepage 6166:9079, History 6279:7588, Destination 6330:11219,
// Split Rules 6334:11768, Profile 6385:15866). Rendered below the md breakpoint; desktop keeps its own layout.

/** Figma back arrow (si:arrow-left-duotone), exported from the design. */
export function BackArrow() {
  return <svg aria-hidden width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M10 8L6 12L10 16M6 12H18" strokeWidth="1.5" strokeMiterlimit="10" strokeLinecap="round" strokeLinejoin="round" stroke="#090F0B" /></svg>;
}

/** Figma "money split" glyph used on wallet/savings rows (exported from the design; colour follows currentColor). */
export function MoneySplitIcon({ size = 14 }: { size?: number }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5.54163 8.02084C5.54163 8.58668 5.97913 9.04168 6.5158 9.04168H7.61245C8.07912 9.04168 8.45829 8.64501 8.45829 8.14918C8.45829 7.61835 8.22496 7.42585 7.8808 7.30335L6.12496 6.69085C5.78079 6.56835 5.54747 6.38168 5.54747 5.84501C5.54747 5.35501 5.92662 4.95251 6.39329 4.95251H7.48996C8.02662 4.95251 8.46413 5.40751 8.46413 5.97335" />
      <path d="M7 4.375V9.625" /><path d="M12.8333 6.99996C12.8333 10.22 10.22 12.8333 6.99996 12.8333C3.77996 12.8333 1.16663 10.22 1.16663 6.99996C1.16663 3.77996 3.77996 1.16663 6.99996 1.16663" />
      <path d="M12.8333 3.49996V1.16663H10.5" /><path d="M9.91663 4.08329L12.8333 1.16663" />
    </svg>
  );
}

/** Figma page header: 44px outlined round back button + 20px semibold title (History - Details 6325:10841). Centered variant for tab roots. */
export function MHeader({ title, back, action, center = false, className }: { title: string; back?: string; action?: ReactNode; center?: boolean; className?: string }) {
  if (center) return <h1 className="py-5 text-center text-[16px] font-medium text-[#171918]">{title}</h1>;
  return (
    <div className={cx("flex items-center justify-between gap-3", className ?? "pb-[21px] pt-[31px]")}>
      <div className="flex min-w-0 items-center gap-4">
        {back && <Link href={back} aria-label="Back" className="flex shrink-0 items-center rounded-[32px] border border-[#d6edfd] p-[10px]"><BackArrow /></Link>}
        <h1 className="truncate text-[20px] font-semibold leading-[28px] text-black">{title}</h1>
      </div>
      {action}
    </div>
  );
}

/** White card with the soft 1px border used across the mobile screens. */
export function MCard({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx("rounded-[16px] bg-white elev-1", className)}>{children}</div>;
}

/** Figma "Filter" segmented tabs (All · Wallets · Transfer / All · Unread · Read). Links so they work without JS. */
export function MTabs({ items, active }: { items: { key: string; label: string; href: string }[]; active: string }) {
  return (
    <nav className="flex h-[40px] w-fit items-center rounded-[12px] border border-[#e4e4e4] bg-[#e4e4e445] p-[2px]">
      {items.map((t) => (
        <Link key={t.key} href={t.href} aria-current={active === t.key ? "page" : undefined}
          className={cx("flex h-full items-center rounded-[10px] px-2 text-[14px] text-black", active === t.key && "bg-white")}>{t.label}</Link>
      ))}
    </nav>
  );
}

/** Two-way segmented switch (Destination: Wallet / Beneficiary). */
export function MSegment({ items, active }: { items: { key: string; label: string; href: string }[]; active: string }) {
  // Figma 6672:9954: white pill, active option solid blue with soft drop shadow, DM Sans medium 16
  return (
    <nav className="mx-auto flex w-fit items-center gap-[10px] rounded-[20px] bg-white px-[10px] py-[7px]">
      {items.map((t) => (
        <Link key={t.key} href={t.href} aria-current={active === t.key ? "page" : undefined}
          className={cx("flex min-w-[111px] items-center justify-center rounded-[12px] px-8 py-[10px] font-[family-name:var(--font-display)] text-[16px] font-medium drop-shadow-[0_5px_5px_#0000000d]", active === t.key ? "bg-[#33a7f5] text-[#f8f8f8]" : "text-[#333]")}>{t.label}</Link>
      ))}
    </nav>
  );
}

/** Figma empty state (History- Empty State 6325:11103): exported list illustration + grey 22px title. */
export function MEmpty({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-5 px-6 py-16 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/figma/empty-list.svg" width={103} height={66} alt="" />
      <p className="text-[22px] font-semibold leading-[1.2] text-[#c0bcbc]">{title}</p>
      {body && <p className="-mt-3 max-w-xs text-[14px] text-[#9e9e9e]">{body}</p>}
      {action}
    </div>
  );
}

/** Figma status badge: green "Success" pill (#eef5f0 / #589e67), with red and amber variants for other states. */
export function MBadge({ status }: { status: string }) {
  const tone = status === "success" ? "bg-[#eef5f0] text-[#589e67]" : status === "failed" ? "bg-[#c659481a] text-[#c65948]" : "bg-[#fff4e5] text-[#b7791f]";
  return <span className={cx("inline-flex h-[21px] items-center rounded-[20px] px-[6px] text-[12px] font-medium leading-[1.4]", tone)}>{statusLabel(status)}</span>;
}

const monthOf = (d: string) => new Date(d).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "Africa/Lagos" });
const day = (d: string) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "Africa/Lagos" });

/** Figma row icon tile: green send for beneficiary transfers, dark send for failed ones, red money glyph for wallets, green money glyph for income. */
function RowTile({ r }: { r: ActivityRow }) {
  if (r.kind === "beneficiary") return <span aria-hidden className={cx("flex size-8 shrink-0 items-center justify-center rounded-[3px]", r.status === "failed" ? "bg-[#171918]" : "bg-[#0f9523]")}><Send2 size={14} color="#fff" /></span>;
  return <span aria-hidden className={cx("flex size-[30px] shrink-0 items-center justify-center rounded-[3px]", r.kind === "in" ? "bg-[#0f95230d] text-[#0f9523]" : "bg-[#c659480d] text-[#c65948]")}><MoneySplitIcon /></span>;
}

/** Figma History list (6279:7589): month heading with rule, 16px-gapped rows, thick white divider between months. */
export function MActivityList({ rows, currency, empty, inCard = false }: { rows: ActivityRow[]; currency: "NGN" | "USD"; empty?: ReactNode; inCard?: boolean }) {
  if (!rows.length) return <>{empty ?? <MEmpty title="No Transaction Yet" />}</>;
  const groups = rows.reduce<[string, ActivityRow[]][]>((acc, r) => {
    const m = monthOf(r.date); const last = acc.at(-1);
    if (last && last[0] === m) last[1].push(r); else acc.push([m, [r]]);
    return acc;
  }, []);
  return (
    <div className="flex flex-col">
      {groups.map(([m, list], gi) => (
        <section key={m} className={cx(inCard ? "px-0" : "px-4", gi > 0 && (inCard ? "mt-5" : "mt-4 border-t-4 border-white pt-4"))}>
          <h2 className="flex items-center gap-[10px] text-[14px] font-medium text-[#171918]">{m.split(" ")[0]}<span className="h-px flex-1 bg-[#e4e4e4]" /></h2>
          <ul className={cx("mt-3 flex flex-col", inCard ? "gap-5" : "gap-4")}>
            {list.map((r) => (
              <li key={r.id}>
                <Link href={r.href ?? "/transactions"} className="flex items-center justify-between gap-3">
                  <span className="flex min-w-0 items-center gap-1">
                    <RowTile r={r} />
                    <span className="flex min-w-0 flex-col gap-1"><span className="truncate text-[14px] text-[#171918]">{r.label}</span><span className="text-[12px] text-[#9e9e9e]">{day(r.date)}</span></span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-[2px]">
                    <span className={cx("text-[14px] font-medium", r.status === "failed" ? "text-[#c65948]" : r.amount > 0 ? "text-[#0f9523]" : "text-[#171918]")}>{formatMoney(r.amount, currency, { sign: true })}</span>
                    <MBadge status={r.status} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Tappable list row (Beneficiaries, Split Rules, Profile menu). */
export function MRow({ href, title, sub, right, icon }: { href: string; title: string; sub?: string; right?: ReactNode; icon?: ReactNode }) {
  return (
    <Link href={href} className="flex items-center gap-3 rounded-[12px] bg-white px-3 py-3.5 shadow-[0_0_0_1px_#f0f0f0]">
      {icon}
      <span className="min-w-0 flex-1"><span className="block truncate text-[14px] text-[#171918]">{title}</span>{sub && <span className="block truncate text-[12px] text-[#A3A3A3]">{sub}</span>}</span>
      {right}<ChevronRight size={18} className="shrink-0 text-[#c4c4c4]" />
    </Link>
  );
}

/** Key/value lines on the Figma "Details" card: grey 14px labels, 14px values, 16px rhythm. */
export function MDetails({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="flex flex-col gap-4 text-[14px]">
      {rows.map(([k, v]) => <div key={k} className="flex items-center justify-between gap-4"><dt className="shrink-0 text-[#8e8e8e]">{k}</dt><dd className="min-w-0 break-words text-right font-[family-name:var(--font-display)] leading-[1.5] text-[#121212]">{v}</dd></div>)}
    </dl>
  );
}

// Figma wallet cards (6458:9819 / 9878 / 9937): tint, solid icon tile and vuesax icon per wallet colour/category.
const W_TINT: Record<string, [string, string, string]> = {
  green: ["rgb(234,255,237)", "13.942%", "#0f9523"], orange: ["rgb(255,237,232)", "23.177%", "#fc4f24"], purple: ["rgb(240,229,255)", "27.652%", "#8a38f5"],
  blue: ["rgb(234,246,255)", "20%", "#33a7f5"], pink: ["rgb(255,232,243)", "20%", "#e5307c"],
};
const W_ICON: Record<string, typeof Airplane> = { Vacation: Airplane, Emergency: Health, Investment: Wallet, Rent: Home2, Education: Teacher, Savings: Moneys, Other: Briefcase };
export function MWalletTile({ w, size = 32 }: { w: { color: string; category: string }; size?: number }) {
  const I = W_ICON[w.category] ?? Wallet;
  return <span aria-hidden className="flex shrink-0 items-center justify-center rounded-[4.8px]" style={{ width: size, height: size, background: (W_TINT[w.color] ?? W_TINT.blue)[2] }}><I size={size * 0.7} color="#fff" /></span>;
}
/** Figma striped progress bar with glass knob (6458:9834). */
export function MProgress({ pct, label }: { pct: number; label: string }) {
  const p = Math.max(0, Math.min(100, pct));
  return (
    <div className="relative h-[25px] w-full" role="progressbar" aria-valuenow={p} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div className="absolute inset-x-0 top-[3px] h-[17.36px] overflow-hidden rounded-[6.6px] bg-[#ecececab]">
        <div className="h-full rounded-l-[6.6px]" style={{ width: `${p}%`, backgroundImage: "repeating-linear-gradient(-45deg, #121212 0 0.9px, #272727 0.9px 3.37px)" }} />
      </div>
      <span aria-hidden className="absolute top-0 size-[25px] -translate-x-1/2 rounded-full border-[0.7px] border-[#121212] bg-[#ffffff33] shadow-[0_0_0.7px_#00000040] backdrop-blur-[1px]" style={{ left: `clamp(12.5px, ${p}%, calc(100% - 12.5px))` }} />
    </div>
  );
}
export function MWalletCard({ w, currency, href }: { w: WalletWithBalance; currency: "NGN" | "USD"; href?: string }) {
  const pct = w.target_minor ? Math.min(100, Math.round((w.balance / w.target_minor) * 100)) : 0;
  const [tint, stop] = W_TINT[w.color] ?? W_TINT.blue;
  const created = new Date(w.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "Africa/Lagos" }).replace(",", "");
  const body = (
    <div className="flex w-full flex-col gap-[10px] overflow-hidden rounded-[20px] border border-white p-3" style={{ backgroundImage: `linear-gradient(180deg, ${tint} ${stop}, transparent 100%), linear-gradient(90deg,#fff,#fff)` }}>
      <div className="flex flex-col gap-5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-[6px]"><MWalletTile w={w} />
            <div className="flex min-w-0 flex-col gap-1"><p className="truncate text-[14px] font-medium text-black">{w.name}</p><p className="text-[12px] text-[#555653]">{w.category}</p></div>
          </div>
          <p className="shrink-0 text-[18px] text-[#171918]">{formatMoney(w.balance, currency)}</p>
        </div>
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-[12px]"><span className="font-medium text-[#696969]">{w.target_minor ? `Target: ${formatMoney(w.target_minor, currency)}` : "No target set"}</span><span className="font-semibold text-black">{pct}%</span></div>
          <MProgress pct={pct} label={`${w.name} progress`} />
        </div>
      </div>
      <div className="flex flex-col gap-[10px]">
        <span aria-hidden className="h-px w-full border-t border-dashed border-[#e7e7f4]" />
        <div className="flex items-center justify-between">
          <p className="flex gap-2 text-[14px] leading-[1.5] text-[#727272]"><span>Created:</span><span>{created}</span></p>
          {href && <span className="flex items-center gap-1 text-[12px] font-medium leading-[1.4] text-[#121212]">View wallet<ArrowRight size={14} color="#121212" /></span>}
        </div>
      </div>
    </div>
  );
  return href ? <Link href={href} className="block w-full">{body}</Link> : body;
}

/** Figma beneficiary row (6676:10578): name/bank, red "Next Split" + green date pill, light arrow. */
export function MBenRow({ href, name, bank, next }: { href: string; name: string; bank: string; next: string }) {
  return (
    <Link href={href} className="flex items-center justify-between gap-2 rounded-[12px] bg-white px-[10px] py-4">
      <span className="flex min-w-0 flex-1 items-center justify-between gap-2">
        <span className="flex min-w-0 flex-col gap-1"><span className="truncate text-[14px] font-medium text-[#171918]">{name}</span><span className="truncate text-[12px] text-[#9e9e9e]">{bank}</span></span>
        <span className="flex shrink-0 flex-col items-end gap-2"><span className="text-[14px] font-medium text-[#c65948]">Next Split</span><span className="inline-flex h-[21px] items-center rounded-[20px] bg-[#eef5f0] px-[6px] text-[12px] font-medium leading-[1.4] text-[#589e67]">{next}</span></span>
      </span>
      <ArrowRight2 size={18} color="#e5e5e5" className="shrink-0" />
    </Link>
  );
}

/** Figma pager dots: 30px black active, 12px faint others. */
export function MDots({ n, active = 0 }: { n: number; active?: number }) {
  if (n < 2) return null;
  return <div aria-hidden className="flex gap-[1.5px]">{Array.from({ length: n }, (_, i) => <i key={i} className={cx("h-1 rounded-full", i === active ? "w-[30px] bg-black" : "w-3 bg-[#0000001a]")} />)}</div>;
}

/** Figma "Linked Rule" block (6713:10841 / 6713:10871): label, bordered card, value + italic last-modified, blue Reconfigure button. */
export function MLinkedRule({ value, modified, href, linked }: { value?: string; modified?: string; href: string; linked: boolean }) {
  return (
    <section className="flex flex-col gap-[10px]">
      <h2 className="text-[14px] font-medium text-[#171918]">Linked Rule</h2>
      <div className="flex flex-col gap-2 rounded-[12px] border border-[#e4e4e4] bg-white p-3">
        {linked ? (
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-col gap-1"><p className="text-[12px] leading-6 text-[#4f4e55]">Allocation Method/Value</p><p className="text-[20px] font-semibold leading-5 tracking-[0.3px] text-[#121212]">{value}</p></div>
            <p className="text-[12px] italic leading-5 tracking-[0.06px] text-[#727a90]">Last Modified: {modified}</p>
          </div>
        ) : <p className="text-[12px] leading-6 text-[#4f4e55]">No split rule sends money here yet.</p>}
        <Link href={href} className="flex h-[37px] w-full items-center justify-center gap-2 rounded-[12px] border border-[#c2e5fc] bg-[#ebf6fe] px-[14px] text-[14px] leading-[1.3] text-[#33a7f5]">
          <Refresh size={16} color="#33a7f5" />{linked ? "Reconfigure Rule" : "Create Rule"}
        </Link>
      </div>
    </section>
  );
}
/** "Nov, 21 2025" as written in the Figma linked-rule card. */
export const figmaModified = (d: string) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "Africa/Lagos" }).replace(" ", ", ").replace(/, (\d{4})$/, " $1");

/** Figma "Recent Activity" block: medium 14 title + blue "See all", 16px gap, white rounded-16 card. */
export function MSection({ title, href, children, bare = false }: { title: string; href?: string; children: ReactNode; bare?: boolean }) {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between text-[14px]"><h2 className="font-medium text-[#171918]">{title}</h2>{href && <Link href={href} className="text-[#33a7f5]">See all</Link>}</div>
      {bare ? children : <div className="rounded-[16px] bg-white px-[10px] py-3">{children}</div>}
    </section>
  );
}
