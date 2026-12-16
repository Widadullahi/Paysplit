import { formatMoney } from "@/lib/core/money";

// Pieces of the Figma mobile Homepage (6291:8909 / 6699:10460) that are drawn from data.

/** Polar point on a circle, angle in degrees clockwise from 12 o'clock. */
const pt = (cx: number, cy: number, r: number, deg: number) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
};
const arc = (cx: number, cy: number, r: number, from: number, to: number) => {
  const [x1, y1] = pt(cx, cy, r, from), [x2, y2] = pt(cx, cy, r, to);
  return `M ${x1} ${y1} A ${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x2} ${y2}`;
};

/**
 * "Available balance gauge" from Figma: 188px open ring (blue = wallets, black = beneficiaries, gap at the bottom),
 * a white dashed inner ring with a soft shadow, and the spend-account remainder in the middle.
 */
export function MGauge({ wallets, beneficiaries, remaining, base, currency }: { wallets: number; beneficiaries: number; remaining: number; base: number; currency: "NGN" | "USD" }) {
  const START = -142, END = 142, GAP = 6; // arc ends measured from the Figma export (bottom gap ≈ 76°)
  const total = wallets + beneficiaries;
  const share = total > 0 ? wallets / total : 0.5;
  const split = START + (END - START) * share;
  const leftPct = base > 0 ? Math.round((remaining / base) * 100) : 0;
  return (
    <div className="flex h-[220px] items-center justify-center" role="img" aria-label={`Spend account remainder ${formatMoney(remaining, currency)}`}>
      <div className="relative size-[200px]">
        <svg className="absolute left-[6px] top-[10px]" width="188" height="188" viewBox="0 0 188 188" fill="none" aria-hidden>
          {share > 0 && <path d={arc(94, 94, 88.6, START, Math.max(START + 1, split - (share < 1 ? GAP / 2 : 0)))} stroke="#33A7F5" strokeWidth="10.8" strokeLinecap="round" />}
          {share < 1 && <path d={arc(94, 94, 88.6, Math.min(END - 1, split + (share > 0 ? GAP / 2 : 0)), END)} stroke="#171918" strokeWidth="10.8" strokeLinecap="round" />}
        </svg>
        <span aria-hidden className="absolute left-[26px] top-[30px] size-[148px] rounded-full border border-dashed border-[#cacaca] bg-white shadow-[0_2px_12px_rgba(0,0,0,0.031)]" />
        <div className="relative flex h-full flex-col items-center justify-center gap-2 pt-[20px] text-center">
          <p className="w-[90px] text-[10px] font-medium text-black">Spend Account Remainder</p>
          <p className="text-[22px] font-semibold text-[#171918]">{formatMoney(remaining, currency)}</p>
          {base > 0 && <p className="-mt-1 text-[8px] text-[#555653]">{leftPct}% Left for Living</p>}
        </div>
      </div>
    </div>
  );
}

type Bucket = { label: string; inflow: number; wallets: number; beneficiaries: number };
const compact = (v: number, currency: "NGN" | "USD") => {
  const sym = currency === "USD" ? "$" : "₦";
  const n = Math.abs(v) / 100;
  const s = n >= 1e6 ? `${+(n / 1e6).toFixed(1)}m` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : `${Math.round(n)}`;
  return `${v < 0 ? "-" : ""}${sym}${s}`;
};

/** Figma "Monthly cash flow" plot: wallets above the zero line (blue), beneficiaries below (black); latest month solid, others faded. */
export function MCashFlow({ data, currency }: { data: Bucket[]; currency: "NGN" | "USD" }) {
  const MID = 148, SPAN = 128; // zero line and usable height either side, from the Figma plot
  const max = Math.max(1, ...data.flatMap((d) => [d.wallets, d.beneficiaries]));
  const ticks = [1, 0.69, 0.38, 0, -0.38, -0.69, -1];
  const sel = data.length - 1;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-[10px]">
        <div className="relative h-[298px] w-[23px] shrink-0 text-center text-[11px] text-[#555653]" aria-hidden>
          {ticks.map((t) => <p key={t} className="absolute left-1/2 w-[34px] -translate-x-1/2 whitespace-nowrap" style={{ top: MID - t * SPAN - 7 }}>{compact(t * max, currency)}</p>)}
        </div>
        <div className="relative min-w-0 flex-1">
          <div className="relative h-[298px] overflow-hidden border-b border-l border-[#e4e4e4]">
            {ticks.filter((t) => t !== 0).map((t) => <span key={t} className="absolute inset-x-0 h-px bg-[#f1f1f1]" style={{ top: MID - t * SPAN }} />)}
            <span className="absolute inset-x-0 border-t-[1.5px] border-dashed border-[#555653]" style={{ top: MID }} />
            <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${data.length}, 1fr)` }}>
              {data.map((d, i) => {
                const up = (d.wallets / max) * SPAN, down = (d.beneficiaries / max) * SPAN, on = i === sel;
                return (
                  <div key={d.label} className="relative border-r border-dashed border-[#e4e4e4] last:border-r-0">
                    {on && <span className="absolute inset-y-0 left-1/2 border-l-[1.5px] border-dashed border-[#555653]" />}
                    <div className="absolute left-1/2 w-[26px] -translate-x-1/2" style={{ top: MID - up, height: up }}>
                      {up > 0 && <><span className={on ? "absolute inset-0 rounded-t-[20px] bg-[#33a7f5]" : "absolute inset-0 rounded-t-[20px] bg-gradient-to-b from-[#eaf6ff] to-white/0"} /><span className="absolute inset-x-0 top-0 h-[2px] bg-[#33a7f5]" /></>}
                    </div>
                    <div className="absolute left-1/2 w-[26px] -translate-x-1/2" style={{ top: MID, height: down }}>
                      {down > 0 && <><span className={on ? "absolute inset-0 rounded-b-[18px] bg-[#191a19]" : "absolute inset-0 rounded-b-[18px] bg-gradient-to-b from-white/0 to-[#f4f4f3]"} /><span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#171918]" /></>}
                    </div>
                    {on && <span className="absolute left-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#33a7f5] bg-[#eaf6ff]" style={{ top: MID }} />}
                  </div>
                );
              })}
            </div>
          </div>
          <div className="mt-4 grid text-center text-[14px] leading-tight text-[#555653]" style={{ gridTemplateColumns: `repeat(${data.length}, 1fr)` }}>
            {data.map((d) => { const [m, y] = d.label.split(" "); return <p key={d.label}>{m}<br />{y}</p>; })}
          </div>
        </div>
      </div>
    </div>
  );
}
