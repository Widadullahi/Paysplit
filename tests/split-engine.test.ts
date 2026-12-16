import { describe, expect, it } from "vitest";
import { planSplit, validateRuleSet, type RuleInput } from "../src/lib/core/split-engine";
import { formatMoney, parseMajor, percentOf } from "../src/lib/core/money";
import { cycleKey, isCycleDue, nextRunDate } from "../src/lib/core/cycle";

const r = (id: string, method: "fixed" | "percent", value: number, priority = 10, createdAt = "2025-01-01"): RuleInput =>
  ({ id, name: id, method, value, priority, createdAt });

describe("money", () => {
  it("parses and formats without floats", () => {
    expect(parseMajor("1,500.50")).toBe(150050);
    expect(parseMajor("0.1") + parseMajor("0.2")).toBe(30);
    expect(() => parseMajor("1.234")).toThrow();
    expect(formatMoney(85000000)).toBe("₦850,000");
    expect(formatMoney(-150050)).toBe("-₦1,500.50");
  });
  it("percentOf floors", () => expect(percentOf(100, 3333)).toBe(33));
});

describe("planSplit", () => {
  it("composes fixed + percent (README example: 600k salary)", () => {
    const base = parseMajor(600000);
    const p = planSplit(base, [r("tithe", "percent", 1000, 1), r("mum", "fixed", parseMajor(100000), 2), r("bro", "fixed", parseMajor(50000), 3), r("save", "fixed", parseMajor(200000), 4)]);
    expect(p.allocations.map((a) => a.amountMinor)).toEqual([6000000, 10000000, 5000000, 20000000]);
    expect(p.remainderMinor).toBe(base - 41000000);
    expect(p.insufficient).toBe(false);
  });
  it("uses full-or-skip when funds are insufficient and evaluates lower priorities against remaining balance", () => {
    const p = planSplit(100000, [r("a", "fixed", 70000, 1), r("b", "fixed", 70000, 2), r("c", "fixed", 1000, 3)]);
    expect(p.allocations.map((a) => [a.amountMinor, a.status])).toEqual([
      [70000, "allocated"],
      [0, "skipped_insufficient"],
      [1000, "allocated"],
    ]);
    expect(p.allocatedMinor + p.remainderMinor).toBe(100000);
    expect(p.remainderMinor).toBe(29000);
    expect(p.insufficient).toBe(true);
  });
  it("is deterministic regardless of input order", () => {
    const rules = [r("b", "percent", 3333, 2), r("a", "percent", 3333, 1), r("c", "percent", 3334, 2, "2025-02-01")];
    expect(planSplit(1001, rules)).toEqual(planSplit(1001, [...rules].reverse()));
  });
  it("keeps the rounding remainder in the main balance", () => {
    const p = planSplit(1001, [r("a", "percent", 3333, 1), r("b", "percent", 3333, 2), r("c", "percent", 3334, 3)]);
    expect(p.allocatedMinor + p.remainderMinor).toBe(1001);
    expect(p.remainderMinor).toBeGreaterThanOrEqual(0);
  });
  it("handles a zero pay-in", () => expect(planSplit(0, [r("a", "fixed", 100)]).allocations[0].status).toBe("skipped_insufficient"));
});

describe("validateRuleSet", () => {
  it("rejects >100% and > salary", () => {
    expect(validateRuleSet([{ method: "percent", value: 6000 }, { method: "percent", value: 5000 }], 0).ok).toBe(false);
    expect(validateRuleSet([{ method: "fixed", value: 90000 }, { method: "percent", value: 2000 }], 100000).ok).toBe(false);
    expect(validateRuleSet([{ method: "fixed", value: 50000 }, { method: "percent", value: 2000 }], 100000).ok).toBe(true);
  });
});

describe("cycle", () => {
  it("uses the user's timezone and catches up missed days", () => {
    const d = new Date("2025-03-31T23:30:00Z"); // already April 1 in Lagos (UTC+1)
    expect(cycleKey(d, "Africa/Lagos")).toBe("2025-04");
    expect(cycleKey(d, "UTC")).toBe("2025-03");
    expect(isCycleDue(new Date("2025-03-27T10:00:00Z"), "Africa/Lagos", 25)).toBe(true);
    expect(isCycleDue(new Date("2025-03-20T10:00:00Z"), "Africa/Lagos", 25)).toBe(false);
  });

  it("supports paydays 29-31 by clamping to the last day of shorter months", () => {
    expect(isCycleDue(new Date("2025-02-28T10:00:00Z"), "UTC", 31)).toBe(true);
    expect(isCycleDue(new Date("2025-02-27T10:00:00Z"), "UTC", 31)).toBe(false);
    expect(isCycleDue(new Date("2024-02-28T10:00:00Z"), "UTC", 31)).toBe(false); // leap year Feb has 29 days
    expect(isCycleDue(new Date("2024-02-29T10:00:00Z"), "UTC", 31)).toBe(true);
    expect(nextRunDate(new Date("2025-01-31T15:00:00Z"), "UTC", 31).toISOString().slice(0, 10)).toBe("2025-02-28");
    expect(nextRunDate(new Date("2025-04-15T15:00:00Z"), "UTC", 31).toISOString().slice(0, 10)).toBe("2025-04-30");
  });
});
