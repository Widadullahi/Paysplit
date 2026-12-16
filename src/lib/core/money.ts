// Money is always an integer number of minor units (kobo / cents). Never a float.
export type Currency = "NGN" | "USD";
const SYMBOL: Record<Currency, string> = { NGN: "₦", USD: "$" };

export function assertMinor(n: number, label = "amount"): number {
  if (!Number.isSafeInteger(n)) throw new Error(`${label} must be an integer number of minor units`);
  return n;
}

/** "1500.50" | 1500.5 → 150050. Rejects more than 2 decimals. */
export function parseMajor(input: string | number): number {
  const s = String(input).replace(/[,\s₦$]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) throw new Error("Enter a valid amount (max 2 decimals)");
  const [w, f = ""] = s.split(".");
  return assertMinor(Number(w) * 100 + Number((f + "00").slice(0, 2)));
}

export function formatMoney(minor: number, currency: Currency = "NGN", opts: { sign?: boolean } = {}): string {
  const neg = minor < 0;
  const abs = Math.abs(minor);
  const whole = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const frac = abs % 100;
  const body = `${SYMBOL[currency]}${whole}${frac ? "." + String(frac).padStart(2, "0") : ""}`;
  if (neg) return `-${body}`;
  return opts.sign ? `+${body}` : body;
}

/** basis points (1500) → "15%" */
export const formatBps = (bps: number) => `${bps / 100}%`;
/** floor(amount * bps / 10000) using integer math only (BigInt guards overflow). */
export function percentOf(amountMinor: number, bps: number): number {
  return Number((BigInt(amountMinor) * BigInt(bps)) / BigInt(10000));
}
