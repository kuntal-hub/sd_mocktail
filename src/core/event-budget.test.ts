import { describe, expect, it } from "vitest";
import { budgetLimit, compareBudget, type EventBudget } from "./event-budget";

const budget = (over: Partial<EventBudget> = {}): EventBudget => ({ mode: "exact", minPaise: null, maxPaise: 10_000_000, strict: false, ...over });
const priced = (totalPaise: number) => ({ status: "PRICED" as const, totalPaise, issues: [] });

describe("budgetLimit", () => {
  it("takes the amount, the upper end of a range, or the amount for one guest times the guests", () => {
    expect(budgetLimit(budget(), 100)).toBe(10_000_000);
    expect(budgetLimit(budget({ mode: "range", minPaise: 5_000_000 }), 100)).toBe(10_000_000);
    expect(budgetLimit(budget({ mode: "per_person", maxPaise: 80_000 }), 300)).toBe(24_000_000);
  });
  it("is unknown without a mode, an amount or, for one person, the guests", () => {
    expect(budgetLimit(budget({ mode: "" }), 100)).toBeNull();
    expect(budgetLimit(budget({ maxPaise: null }), 100)).toBeNull();
    expect(budgetLimit(budget({ mode: "per_person" }), 0)).toBeNull();
  });
});

describe("compareBudget (BME-03)", () => {
  it("says by how much an estimate is over or under", () => {
    expect(compareBudget(budget(), 100, priced(12_500_000), false)).toEqual({ state: "over", limit: 10_000_000, over: 2_500_000 });
    expect(compareBudget(budget(), 100, priced(9_000_000), false)).toEqual({ state: "within", limit: 10_000_000, left: 1_000_000 });
    expect(compareBudget(budget(), 100, priced(10_000_000), false)).toMatchObject({ state: "within", left: 0 });
  });
  it("never says that something without a price fits", () => {
    expect(compareBudget(budget(), 100, { status: "ON_REQUEST", totalPaise: null, issues: [] }, false)).toMatchObject({ state: "open", known: 0 });
    expect(compareBudget(budget(), 100, { status: "PARTIAL", totalPaise: 1_000, issues: [] }, false)).toMatchObject({ state: "open", known: 1_000 });
    expect(compareBudget(budget(), 100, priced(1_000), true)).toMatchObject({ state: "open" });
  });
  it("is over as soon as the known part alone is too much", () => {
    expect(compareBudget(budget(), 100, { status: "PARTIAL", totalPaise: 11_000_000, issues: [] }, true)).toMatchObject({ state: "over", over: 1_000_000 });
  });
  it("says nothing without a budget", () => {
    expect(compareBudget(budget({ mode: "" }), 100, priced(1), false)).toEqual({ state: "none" });
  });
});
