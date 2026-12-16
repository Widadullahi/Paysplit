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
/**
 * Is the fixed-day cycle for `now` due? True on/after the payday day, so a missed day (outage) is caught up
 * on the next scheduler tick. De-duplication is by run_key (user + cycle), not by this function.
 */
export function isCycleDue(now: Date, timeZone: string, paydayDay: number): boolean {
  return zonedParts(now, timeZone).day >= paydayDay;
}
export function nextRunDate(now: Date, timeZone: string, paydayDay: number): Date {
  const { year, month, day } = zonedParts(now, timeZone);
  const m = day >= paydayDay ? month + 1 : month;
  return new Date(Date.UTC(year + Math.floor((m - 1) / 12), (m - 1) % 12, paydayDay, 12));
}
