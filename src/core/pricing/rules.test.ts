import { describe, expect, it } from "vitest";
import { chargeRule, fromPriceOf } from "./rules";
import { rs } from "./test-config";
import type { PriceRule } from "./types";

const rule = (type: PriceRule["type"], sellingPaise: number | null, more: Partial<PriceRule> = {}): PriceRule => ({ type, sellingPaise, ...more });
const charge = (r: PriceRule, input: { guests?: number; qty?: number; date?: string } = {}) =>
  chargeRule(r, { guests: 100, date: "2026-06-01", ...input });

describe("every price type (SRV-04)", () => {
  const tiers = [
    { min: 1, max: 100, sellingPaise: rs(20) },
    { min: 101, max: 300, sellingPaise: rs(15) },
    { min: 301, max: null, sellingPaise: null },
  ];
  it.each([
    ["FIXED ignores counts", rule("FIXED", rs(500)), { qty: 3 }, 1, rs(500)],
    ["PER_PERSON uses the guests", rule("PER_PERSON", rs(50)), {}, 100, rs(5000)],
    ["PER_PERSON for some people only", rule("PER_PERSON", rs(50)), { qty: 12 }, 12, rs(600)],
    ["PER_PLATE", rule("PER_PLATE", rs(15)), {}, 100, rs(1500)],
    ["PER_UNIT", rule("PER_UNIT", rs(30)), { qty: 4 }, 4, rs(120)],
    ["PER_HOUR", rule("PER_HOUR", rs(30)), { qty: 5 }, 5, rs(150)],
    ["PER_DAY without a number is one day", rule("PER_DAY", rs(30)), {}, 1, rs(30)],
    ["PER_TRIP", rule("PER_TRIP", rs(900)), { qty: 2 }, 2, rs(1800)],
    ["QUANTITY_TIERS: price each", rule("QUANTITY_TIERS", null, { tiers }), { qty: 150 }, 150, rs(2250)],
    ["QUANTITY_TIERS at a boundary", rule("QUANTITY_TIERS", null, { tiers }), { qty: 100 }, 100, rs(2000)],
    ["GUEST_TIERS: one price for the event", rule("GUEST_TIERS", null, { tiers }), {}, 1, rs(20)],
    ["PER_N_GUESTS rounds up", rule("PER_N_GUESTS", rs(800), { perNGuests: 30 }), {}, 4, rs(3200)],
    ["a quantity starts at the minimum", rule("PER_HOUR", rs(30), { minQty: 3 }), {}, 3, rs(90)],
  ])("%s", (_, r, input, qty, amountPaise) => {
    expect(charge(r, input)).toMatchObject({ qty, amountPaise, issue: null });
  });

  it.each([
    ["an empty price", rule("PER_PERSON", null), {}],
    ["an empty tier", rule("QUANTITY_TIERS", null, { tiers }), { qty: 301 }],
    ["no tier for this count", rule("GUEST_TIERS", null, { tiers: [{ min: 1, max: 50, sellingPaise: 1 }] }), {}],
    ["Custom: agreed for each event", rule("CUSTOM", rs(9000)), {}],
    ["Price on Request", rule("ON_REQUEST", rs(1)), {}],
    ["one per N guests without N", rule("PER_N_GUESTS", rs(800)), {}],
  ])("has no amount for %s", (_, r, input) => {
    expect(charge(r, input)).toMatchObject({ amountPaise: null, issue: null });
  });
});

describe("limits (SRV-06)", () => {
  it("never charges less than the minimum charge", () => {
    expect(charge(rule("PER_HOUR", rs(100), { minChargePaise: rs(500) }), { qty: 2 })).toMatchObject({ amountPaise: rs(500), minimumApplied: true });
    expect(charge(rule("PER_HOUR", rs(100), { minChargePaise: rs(500) }), { qty: 5 })).toMatchObject({ amountPaise: rs(500), minimumApplied: false });
  });
  it("refuses quantities outside the range and says the limit", () => {
    const r = rule("PER_UNIT", rs(1), { minQty: 10, maxQty: 20 });
    expect(charge(r, { qty: 9 })).toMatchObject({ amountPaise: null, issue: { code: "BELOW_MINIMUM", limit: 10 } });
    expect(charge(r, { qty: 21 })).toMatchObject({ amountPaise: null, issue: { code: "ABOVE_MAXIMUM", limit: 20 } });
    expect([10, 20].map((qty) => charge(r, { qty }).issue)).toEqual([null, null]);
  });
  it("applies on the first and last day, and not outside", () => {
    const r = rule("FIXED", rs(1), { validFrom: "2026-06-01", validTo: "2026-06-30" });
    const code = (date: string) => charge(r, { date }).issue?.code ?? null;
    expect(["2026-05-31", "2026-06-01", "2026-06-30", "2026-07-01"].map(code)).toEqual(["NOT_ON_THIS_DATE", null, null, "NOT_ON_THIS_DATE"]);
  });
});

describe("'From' prices", () => {
  const TODAY = "2026-06-01";
  const from = (...rules: PriceRule[]) => fromPriceOf(rules.map((r, i) => ({ ...r, isDefault: i === 0 })), TODAY);
  it("takes the lowest price that counts the same thing as the default one", () => {
    expect(from(rule("PER_HOUR", rs(500)), rule("PER_HOUR", rs(400)), rule("FIXED", rs(1)))).toEqual({ paise: rs(400), unit: "PER_HOUR" });
  });
  it("includes extras and minimum charges in one-off prices", () => {
    expect(from(rule("FIXED", rs(500), { additionalPaise: rs(50), minChargePaise: rs(600) }))).toEqual({ paise: rs(650), unit: "FIXED" });
  });
  it("shows the starting price of custom work and the lowest tier", () => {
    expect(from(rule("CUSTOM", rs(9000)))).toEqual({ paise: rs(9000), unit: "FIXED" });
    expect(from(rule("QUANTITY_TIERS", null, { tiers: [{ min: 1, max: 9, sellingPaise: rs(20) }, { min: 10, max: null, sellingPaise: rs(15) }] }))).toEqual({ paise: rs(15), unit: "PER_UNIT" });
  });
  it("is empty without prices, and skips offers that are over", () => {
    expect(from()).toBeNull();
    expect(from(rule("FIXED", null))).toBeNull();
    expect(from(rule("FIXED", rs(5), { validTo: "2026-05-31" }))).toBeNull();
    expect(from(rule("FIXED", null), rule("PER_HOUR", rs(5)))).toEqual({ paise: rs(5), unit: "PER_HOUR" });
  });
});
