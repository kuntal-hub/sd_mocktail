import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { sum } from "../money";
import { costOf } from "./cost";
import { price } from "./engine";
import { pricePackage } from "./packages";
import { rs, testConfig } from "./test-config";
import {
  CATERING_TYPES,
  COMPONENT_KEYS,
  type CateringSelection,
  type PriceResult,
  type PricingConfig,
  type PricingSelection,
  RULE_TYPES,
  type SelectedSlot,
  SERVING_COMPONENTS,
} from "./types";

/** Random prices, many of them missing; random choices, many of them wrong. */
const base = testConfig();
const amount = fc.option(fc.integer({ min: 0, max: 500_000 }), { nil: null, freq: 4 });
const count = fc.oneof({ weight: 8, arbitrary: fc.integer({ min: 1, max: 1200 }) }, { weight: 1, arbitrary: fc.constantFrom(0, -3, 1.5, 100_000, 100_001) });

const rule = fc.record({
  type: fc.constantFrom(...RULE_TYPES),
  sellingPaise: amount,
  additionalPaise: amount,
  perNGuests: fc.option(fc.integer({ min: 1, max: 60 }), { nil: null }),
  minQty: fc.option(fc.integer({ min: 1, max: 5 }), { nil: null }),
  maxQty: fc.option(fc.integer({ min: 5, max: 900 }), { nil: null }),
  minChargePaise: amount,
  tiers: fc.tuple(amount, amount).map(([a, b]) => [
    { min: 1, max: 100, sellingPaise: a },
    { min: 101, max: null, sellingPaise: b },
  ]),
});
const component = fc.record({ mode: fc.constantFrom("included" as const, "optional" as const, "not_offered" as const), rule });
const typeConfig = (type: (typeof CATERING_TYPES)[number]) =>
  fc.record({
    enabled: fc.oneof({ weight: 9, arbitrary: fc.constant(true) }, { weight: 1, arbitrary: fc.constant(false) }),
    servingMode: fc.constantFrom("included" as const, "separate" as const),
    cells: fc.tuple(...base.catering.types[type].cells.map((c) => amount.map((sellingPaise) => ({ ...c, sellingPaise })))),
    components: fc.record(Object.fromEntries(COMPONENT_KEYS.map((k) => [k, component])) as Record<(typeof COMPONENT_KEYS)[number], typeof component>),
  });
const config: fc.Arbitrary<PricingConfig> = fc
  .record({
    FOOD_ONLY: typeConfig("FOOD_ONLY"),
    SERVING_ONLY: typeConfig("SERVING_ONLY"),
    FOOD_SERVING: typeConfig("FOOD_SERVING"),
    COMPLETE: typeConfig("COMPLETE"),
    surcharge: amount,
    counter: rule,
    service: rule,
    transport: fc.option(rule, { nil: null }),
    discount: fc.record({ percent: fc.boolean(), bp: fc.integer({ min: 0, max: 10_000 }), paise: fc.integer({ min: 0, max: 9e8 }), cap: amount, min: amount }),
    tax: fc.record({ enabled: fc.boolean(), rateBp: fc.integer({ min: 0, max: 2800 }), pricesIncludeTax: fc.boolean() }),
  })
  .map(({ surcharge, counter, service, transport, discount, tax, ...types }) => {
    const c = testConfig();
    c.catering.types = types;
    c.dishes.premium60!.surchargePaise = surcharge;
    c.dishes.fuchka!.counterRule = counter;
    c.services.mandap!.rules = [{ id: "one", name: { en: "", bn: "" }, isDefault: true, ...service }];
    c.zones.A!.transportRule = transport;
    c.tax = { ...c.tax, ...tax };
    c.discounts = [
      {
        id: "o",
        name: { en: "", bn: "" },
        kind: discount.percent ? "percent" : "fixed",
        valueBp: discount.bp,
        valuePaise: discount.paise,
        capPaise: discount.cap,
        minOrderPaise: discount.min,
        validFrom: null,
        validTo: null,
        eventTypeIds: [],
      },
    ];
    return c;
  });

const slot: fc.Arbitrary<SelectedSlot> = fc.record({
  key: fc.string({ maxLength: 4 }),
  rule: fc.constantFrom("single" as const, "choose_one" as const, "alternatives" as const),
  dishIds: fc.array(fc.constantFrom("d1", "d2", "d3", "water", "premium60", "premium40", "fuchka", "gone"), { maxLength: 3 }),
});
const catering: fc.Arbitrary<CateringSelection> = fc.record({
  type: fc.constantFrom(...CATERING_TYPES),
  guests: count,
  menu: fc.array(slot, { maxLength: 25 }),
  components: fc.array(fc.record({ key: fc.constantFrom(...COMPONENT_KEYS) }), { maxLength: 4 }),
});
const services = fc.array(
  fc.oneof(
    fc.record({ serviceId: fc.constantFrom("mandap", "photo", "gifts", "unpriced", "gone") }),
    fc.record({ serviceId: fc.constantFrom("mandap", "photo"), qty: count }),
  ),
  { maxLength: 4 },
);
const selection: fc.Arbitrary<PricingSelection> = fc.record({
  guests: count,
  today: fc.constant("2026-06-01"),
  catering: fc.option(catering, { nil: null }),
  services,
  zoneId: fc.constantFrom(null, "A", "B", "gone"),
});

const RUNS = { numRuns: 1500 };

function checkSums(r: PriceResult): void {
  const known = r.lines.flatMap((l) => (l.amountPaise === null ? [] : [l.amountPaise]));
  const missing = r.lines.filter((l) => l.amountPaise === null).length;
  if (r.status === "ON_REQUEST") {
    expect(r.totalPaise).toBeNull();
    return;
  }
  expect(r.totalPaise).toBe(sum(known));
  expect(r.totalPaise! % 100).toBe(0);
  expect(r.totalPaise!).toBeGreaterThanOrEqual(0);
  expect(r.status).toBe(missing > 0 ? "PARTIAL" : "PRICED");
}

describe("always true (PTEST-01 to 08)", () => {
  it("lines add up exactly to the total, which is never negative and in whole rupees", () => {
    fc.assert(fc.property(config, selection, (c, s) => checkSums(price(c, s))), RUNS);
  });

  it("the same input gives the same result, and nothing is changed on the way", () => {
    fc.assert(
      fc.property(config, selection, (c, s) => {
        const before = JSON.stringify([c, s]);
        // What the browser holds has been through JSON; the server's copy has not.
        expect(price(JSON.parse(JSON.stringify(c)) as PricingConfig, s)).toEqual(price(c, s));
        expect(JSON.stringify([c, s])).toBe(before);
      }),
      { numRuns: 300 },
    );
  });

  it("Serving Only has no food line; Food Only has no serving the customer did not ask for", () => {
    fc.assert(
      fc.property(config, selection, (c, s) => {
        const r = price(c, s);
        const kinds = r.lines.map((l) => l.kind);
        if (s.catering?.type === "SERVING_ONLY") {
          expect(kinds).not.toContain("food");
          expect(kinds).not.toContain("premium");
          expect(kinds).not.toContain("counter");
          if (r.catering) expect(r.catering.foodSubtotalPaise).toBe(0);
        }
        if (s.catering?.type === "FOOD_ONLY") {
          const asked = new Set(s.catering.components!.map((x) => x.key));
          expect(kinds).not.toContain("serving");
          for (const key of SERVING_COMPONENTS) {
            expect(r.included).not.toContain(key);
            if (!asked.has(key)) expect(r.lines.map((l) => l.component)).not.toContain(key);
          }
        }
      }),
      RUNS,
    );
  });

  it("nothing is both included and charged", () => {
    fc.assert(
      fc.property(config, selection, (c, s) => {
        const r = price(c, s);
        const charged = new Set(r.lines.map((l) => (l.kind === "transport" ? "transport" : l.kind === "serving" ? "serving_staff" : l.component)));
        // For Serving Only the serving line is the rate itself.
        if (s.catering?.type !== "SERVING_ONLY") for (const key of r.included) expect(charged.has(key), key).toBe(false);
        expect(new Set(r.lines.map((l) => l.id)).size, "ids are unique").toBe(r.lines.length);
      }),
      RUNS,
    );
  });

  it("package lines add up, and an unchanged package costs its base price", () => {
    const fair = (c: CateringSelection) => Number.isInteger(c.guests) && c.guests > 0 && c.guests <= 100_000;
    fc.assert(
      fc.property(config, catering.filter(fair), catering, services, selection, fc.integer({ min: 0, max: 5_000_000 }), fc.integer({ min: -20_000, max: 20_000 }), (c, from, to, included, s, rupees, offset) => {
        const pkg = { id: "p", basePricePaise: rs(rupees), base: { catering: from, services: included.map((x) => ({ ...x, required: false })) }, perPlateOffsetPaise: offset, discounts: [] };
        const same = pricePackage({ ...c, tax: { ...c.tax, enabled: false } }, pkg, { ...s, guests: from.guests, catering: from, services: included, zoneId: null });
        expect(same.totalPaise).toBe(rs(rupees));
        expect(same.status).toBe("PRICED");
        checkSums(pricePackage(c, pkg, { ...s, catering: to }));
      }),
      RUNS,
    );
  });

  it("a fully priced package costs base price + engine(customised) - engine(base) (§9.6)", () => {
    const money = fc.integer({ min: 0, max: 900 }).map(rs);
    const full = fc.record({
      type: fc.constantFrom(...RULE_TYPES.filter((t) => t !== "CUSTOM" && t !== "ON_REQUEST")),
      sellingPaise: money,
      perNGuests: fc.integer({ min: 1, max: 60 }),
      minChargePaise: money,
      additionalPaise: money,
      tiers: fc.tuple(money, money).map(([a, b]) => [{ min: 1, max: 100, sellingPaise: a }, { min: 101, max: null, sellingPaise: b }]),
    });
    const input = fc.record({
      rates: fc.array(money, { minLength: 48, maxLength: 48 }),
      counter: full,
      service: full,
      parts: fc.array(fc.record({ mode: fc.constantFrom("included" as const, "optional" as const), rule: full }), { minLength: 11, maxLength: 11 }),
      separate: fc.boolean(),
    });
    const goodMenu = fc.array(slot.map((s) => ({ ...s, dishIds: s.dishIds.filter((d) => d !== "gone") })), { maxLength: 22 });
    const good = fc.record({
      type: fc.constantFrom(...CATERING_TYPES),
      guests: fc.integer({ min: 1, max: 900 }),
      menu: goodMenu.map((m) => [{ key: "x", rule: "single" as const, dishIds: ["d9"] }, ...m]),
      components: fc.uniqueArray(fc.constantFrom(...COMPONENT_KEYS)).map((keys) => keys.map((key) => ({ key }))),
    });
    const goodServices = fc.array(
      fc.record({ serviceId: fc.constantFrom("mandap", "gifts"), qty: fc.option(fc.integer({ min: 1, max: 400 }), { nil: undefined }) }),
      { maxLength: 3 },
    );
    let compared = 0;
    fc.assert(
      fc.property(input, good, good, goodServices, goodServices, (i, from, to, had, has) => {
        const c = testConfig();
        let n = 0;
        for (const type of CATERING_TYPES) {
          const t = c.catering.types[type];
          t.cells = t.cells.map((cell) => ({ ...cell, sellingPaise: i.rates[n++]! }));
          t.servingMode = i.separate ? "separate" : "included";
          COMPONENT_KEYS.forEach((key, k) => (t.components[key] = i.parts[k]!));
        }
        c.dishes.fuchka!.counterRule = i.counter;
        c.services.mandap!.rules = [{ id: "one", name: { en: "", bn: "" }, isDefault: true, ...i.service }];
        const engine = (m: typeof from, services: typeof had) => price(c, { guests: m.guests, today: "2026-06-01", catering: m, services });
        const [before, after] = [engine(from, had), engine(to, has)];
        expect([before.status, after.status]).toEqual(["PRICED", "PRICED"]);
        const expected = rs(5_000_000) + after.totalPaise! - before.totalPaise!;
        const pkg = { id: "p", basePricePaise: rs(5_000_000), base: { catering: from, services: had.map((s) => ({ ...s, required: false })) }, perPlateOffsetPaise: 0, discounts: [] };
        const result = pricePackage(c, pkg, { guests: to.guests, today: "2026-06-01", catering: to, services: has });
        if (expected < 0) return;
        compared++;
        expect(result.totalPaise).toBe(expected);
        checkSums(result);
      }),
      RUNS,
    );
    expect(compared).toBeGreaterThan(1000);
  });

  it("costs never go below zero and a missing cost is never 0", () => {
    fc.assert(
      fc.property(config, selection, (c, s) => {
        const cost = costOf(c, s);
        expect(cost.knownPaise).toBeGreaterThanOrEqual(0);
        expect(cost.complete).toBe(cost.lines.length > 0 && cost.lines.every((l) => l.amountPaise !== null));
      }),
      { numRuns: 300 },
    );
  });
});
