import { assertMinor, percentOf } from "./money";

export interface RuleInput {
  id: string;
  name: string;
  priority: number; // lower runs first
  method: "fixed" | "percent";
  value: number; // fixed: minor units; percent: basis points
  createdAt: string;
}

export type Allocation = {
  ruleId: string;
  name: string;
  amountMinor: number;
  /** requested amount before being capped by available funds */
  requestedMinor: number;
  status: "allocated" | "partial" | "skipped_insufficient";
};

export interface SplitPlan {
  baseMinor: number;
  allocations: Allocation[];
  allocatedMinor: number;
  /** stays in the user's collection (spend) balance: base − allocated, includes rounding remainder */
  remainderMinor: number;
  insufficient: boolean;
}

/**
 * Deterministic allocation.
 *  - Order: priority asc, then createdAt asc, then id (total order → same input, same plan).
 *  - Percent rules are a share of the pay-in base (floored); fixed rules are exact.
 *  - If the running total would exceed the base, the rule that crosses the line gets what is left
 *    (partial) and every later rule is skipped. Money is never created.
 *  - The floor remainder stays in the user's main balance.
 */
export function planSplit(baseMinor: number, rules: RuleInput[]): SplitPlan {
  assertMinor(baseMinor, "base");
  if (baseMinor < 0) throw new Error("base must be >= 0");
  const ordered = [...rules].sort(
    (a, b) => a.priority - b.priority || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
  );
  let left = baseMinor;
  let insufficient = false;
  const allocations: Allocation[] = ordered.map((r) => {
    const requested = r.method === "fixed" ? assertMinor(r.value) : percentOf(baseMinor, r.value);
    if (requested === 0) return { ruleId: r.id, name: r.name, amountMinor: 0, requestedMinor: 0, status: "skipped_insufficient" as const };
    if (requested <= left) {
      left -= requested;
      return { ruleId: r.id, name: r.name, amountMinor: requested, requestedMinor: requested, status: "allocated" as const };
    }
    insufficient = true;
    const give = left;
    left = 0;
    return { ruleId: r.id, name: r.name, amountMinor: give, requestedMinor: requested, status: give > 0 ? ("partial" as const) : ("skipped_insufficient" as const) };
  });
  const allocatedMinor = allocations.reduce((s, a) => s + a.amountMinor, 0);
  return { baseMinor, allocations, allocatedMinor, remainderMinor: baseMinor - allocatedMinor, insufficient };
}

export interface RuleSetCheck { ok: boolean; errors: string[]; totalPercentBps: number; totalFixedMinor: number }

/** Save-time validation: reject over-allocation against 100% and against the user's monthly salary baseline. */
export function validateRuleSet(rules: Pick<RuleInput, "method" | "value">[], monthlySalaryMinor: number): RuleSetCheck {
  const totalPercentBps = rules.filter((r) => r.method === "percent").reduce((s, r) => s + r.value, 0);
  const totalFixedMinor = rules.filter((r) => r.method === "fixed").reduce((s, r) => s + r.value, 0);
  const errors: string[] = [];
  if (totalPercentBps > 10000) errors.push("Percentage rules add up to more than 100%.");
  if (monthlySalaryMinor > 0) {
    const projected = totalFixedMinor + percentOf(monthlySalaryMinor, Math.min(totalPercentBps, 10000));
    if (projected > monthlySalaryMinor) errors.push("These rules allocate more than your monthly salary.");
  }
  return { ok: errors.length === 0, errors, totalPercentBps, totalFixedMinor };
}
