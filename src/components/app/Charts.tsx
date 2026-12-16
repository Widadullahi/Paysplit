import { formatMoney } from "@/lib/core/money";

type Bucket = { label: string; inflow: number; wallets: number; beneficiaries: number };

/** Diverging monthly bars: inflow above the axis (blue), wallet + beneficiary outflow below (dark). */
export function CashFlowChart({ data, currency = "NGN" }: { data: Bucket[]; currency?: "NGN" | "USD" }) {
  const max = Math.max(1, ...data.map((d) => Math.max(d.inflow, d.wallets + d.beneficiaries)));
  const W = 880, H = 300, mid = H / 2, col = W / data.length, bw = Math.min(76, col * 0.8);
  const ticks = [1, 0.66, 0.33, 0, -0.33, -0.66, -1];
  return (
    <figure>
      <svg viewBox={`0 0 ${W + 50} ${H + 30}`} className="h-auto w-full" role="img" aria-label="Monthly income versus money split out">
        <defs>
          <linearGradient id="gin" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#33A7F5" /><stop offset="1" stopColor="#33A7F5" stopOpacity=".55" /></linearGradient>
          <linearGradient id="gout" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#111" stopOpacity=".55" /><stop offset="1" stopColor="#111" /></linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={50} x2={W + 50} y1={mid - t * (mid - 10)} y2={mid - t * (mid - 10)} stroke={t === 0 ? "#414141" : "#ebebeb"} strokeDasharray={t === 0 ? "6 6" : undefined} />
            <text x={44} y={mid - t * (mid - 10) + 4} textAnchor="end" fontSize="11" fill="#5f5f5f">{t === 0 ? "0" : `${t > 0 ? "" : "-"}${compact(Math.abs(t) * max)}`}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const x = 50 + i * col + (col - bw) / 2;
          const hi = (d.inflow / max) * (mid - 10), ho = ((d.wallets + d.beneficiaries) / max) * (mid - 10);
          return (
            <g key={d.label}>
              <title>{`${d.label}: +${formatMoney(d.inflow, currency)} in, -${formatMoney(d.wallets + d.beneficiaries, currency)} split`}</title>
              {hi > 0 && <rect x={x} y={mid - hi} width={bw} height={hi} rx={8} fill="url(#gin)" />}
              {ho > 0 && <rect x={x} y={mid} width={bw} height={ho} rx={8} fill="url(#gout)" />}
              <text x={x + bw / 2} y={H + 22} textAnchor="middle" fontSize="13" fill="#414141">{d.label}</text>
            </g>
          );
        })}
      </svg>
      <figcaption className="sr-only">
        <table><tbody>{data.map((d) => <tr key={d.label}><th>{d.label}</th><td>{formatMoney(d.inflow, currency)} in</td><td>{formatMoney(d.wallets + d.beneficiaries, currency)} out</td></tr>)}</tbody></table>
      </figcaption>
    </figure>
  );
}
function compact(minor: number) {
  const v = minor / 100;
  return v >= 1e6 ? `${+(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `${Math.round(v / 1e3)}k` : String(Math.round(v));
}

export function PartitionRing({ remaining, base, currency = "NGN", label = "Salary Remaining" }: { remaining: number; base: number; currency?: "NGN" | "USD"; label?: string }) {
  const pct = base > 0 ? remaining / base : 0;
  const r = 80, c = 2 * Math.PI * r;
  return (
    <div className="relative mx-auto h-52 w-52">
      <svg viewBox="0 0 200 200" className="h-full w-full -rotate-90" aria-hidden>
        <circle cx="100" cy="100" r={r} fill="none" stroke="#e1e1e1" strokeWidth="12" />
        <circle cx="100" cy="100" r={r} fill="none" stroke="#111" strokeWidth="12" strokeDasharray={`${c * (1 - pct)} ${c}`} strokeLinecap="round" />
        <circle cx="100" cy="100" r={r} fill="none" stroke="#33A7F5" strokeWidth="12" strokeDasharray={`${c * pct} ${c}`} strokeDashoffset={-c * (1 - pct)} strokeLinecap="round" />
        <circle cx="100" cy="100" r="64" fill="none" stroke="#c2c2c2" strokeDasharray="4 6" />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-xs text-ink-800">{label}</span>
        <span className="text-2xl font-medium">{formatMoney(remaining, currency)}</span>
        <span className="text-xs text-success">{Math.round(pct * 100)}% Left</span>
      </div>
    </div>
  );
}
