/** Timezone-aware pay-cycle helpers. A cycle is one calendar month in the user's timezone. */
export function zonedParts(date: Date, timeZone: string) {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
  const p = Object.fromEntries(f.formatToParts(date).map((x) => [x.type, x.value]));
  return { year: Number(p.year), month: Number(p.month), day: Number(p.day) };
}
export const cycleKey = (date: Date, timeZone: string) => {
  const { year, month } = zonedParts(date, timeZone);
  return `${year}-${String(month).padStart(2, "0")}`;
};
const lastDayOfMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();
const clampPayday = (year: number, month: number, paydayDay: number) => Math.min(Math.max(1, paydayDay), lastDayOfMonth(year, month));

/**
 * Is the fixed-day cycle for `now` due? True on/after the payday day (clamped to month end),
 * so a missed day (outage) or 29-31 in shorter months is caught up cleanly.
 */
export function isCycleDue(now: Date, timeZone: string, paydayDay: number): boolean {
  const { year, month, day } = zonedParts(now, timeZone);
  return day >= clampPayday(year, month, paydayDay);
}
export function nextRunDate(now: Date, timeZone: string, paydayDay: number): Date {
  const { year, month, day } = zonedParts(now, timeZone);
  const dueThisMonth = clampPayday(year, month, paydayDay);
  const m = day >= dueThisMonth ? month + 1 : month;
  const targetYear = year + Math.floor((m - 1) / 12);
  const targetMonth = ((m - 1) % 12) + 1;
  return new Date(Date.UTC(targetYear, targetMonth - 1, clampPayday(targetYear, targetMonth, paydayDay), 12));
}
