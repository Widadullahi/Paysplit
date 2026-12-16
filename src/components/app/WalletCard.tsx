import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { cx } from "@/components/ui";
import { formatMoney } from "@/lib/core/money";
import type { WalletWithBalance } from "@/lib/server/queries";
import { WalletIcon, walletTone } from "./WalletBits";

export function WalletCard({ w, currency }: { w: WalletWithBalance; currency: "NGN" | "USD" }) {
  const pct = w.target_minor ? Math.min(100, Math.round((w.balance / w.target_minor) * 100)) : null;
  return (
    <article className={cx("flex flex-col rounded-2xl border border-ink-100 p-5", walletTone(w.color).soft)}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3"><WalletIcon w={w} size="lg" /><div><h3 className="font-medium">{w.name}</h3><p className="text-sm text-ink-700">{w.category}</p></div></div>
        <p className="text-2xl font-medium">{formatMoney(w.balance, currency)}</p>
      </div>
      <div className="mt-8">
        <div className="flex justify-between text-sm"><span className="text-ink-700">{w.target_minor ? `Target: ${formatMoney(w.target_minor, currency)}` : "No target set"}</span>{pct !== null && <b className="font-medium">{pct}%</b>}</div>
        <div className="mt-2 h-6 rounded-full bg-ink-100" role="progressbar" aria-valuenow={pct ?? 0} aria-valuemin={0} aria-valuemax={100} aria-label={`${w.name} progress`}>
          <div className="hatch relative h-full rounded-full bg-ink-850" style={{ width: `${Math.max(pct ?? 0, 4)}%` }}><span className="absolute -right-3 -top-1 h-8 w-8 rounded-full border-2 border-ink-850 bg-gradient-to-b from-white to-ink-200" /></div>
        </div>
      </div>
      <div className="mt-6 flex items-center justify-between border-t border-ink-100 pt-4 text-sm">
        <span className="text-ink-700">Created: {new Date(w.created_at).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}</span>
        <Link href={`/destinations/wallets/${w.id}`} className="flex items-center gap-1 font-medium">View wallet <ArrowRight size={14} /></Link>
      </div>
    </article>
  );
}
