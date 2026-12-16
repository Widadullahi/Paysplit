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
  /** requested amount before checking available funds */
  requestedMinor: number;
  /** funds available when this rule was evaluated */
  availableMinor: number;
  status: "allocated" | "skipped_insufficient";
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
 * Deterministic allocation (PRD v1.2 §9.2):
 *  - Order: priority asc (1 highest .. 10 lowest), then createdAt asc, then id.
 *  - Percent rules are a share of the original confirmed salary base (floored); fixed rules are exact.
 *  - A rule executes only if its full requested amount is available; otherwise it is skipped
 *    (Skipped — Insufficient Funds) and subsequent rules continue against remaining funds.
 *  - Any remainder stays in the user's main collection balance.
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
    if (requested === 0) {
      return { ruleId: r.id, name: r.name, amountMinor: 0, requestedMinor: 0, availableMinor: left, status: "skipped_insufficient" as const };
    }
    if (requested <= left) {
      const availableMinor = left;
      left -= requested;
      return { ruleId: r.id, name: r.name, amountMinor: requested, requestedMinor: requested, availableMinor, status: "allocated" as const };
    }
    insufficient = true;
    return { ruleId: r.id, name: r.name, amountMinor: 0, requestedMinor: requested, availableMinor: left, status: "skipped_insufficient" as const };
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
