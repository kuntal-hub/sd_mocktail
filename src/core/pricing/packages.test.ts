import { describe, expect, it } from "vitest";
import { packageOffset, pricePackage } from "./packages";
import { meal, menuOf, rs, testConfig } from "./test-config";
import type { CateringSelection, PackageForPricing, PriceResult, PricingConfig, PricingSelection } from "./types";

const TODAY = "2026-06-01";
const pkg = (over: Partial<PackageForPricing> = {}): PackageForPricing => ({
  id: "pkg",
  basePricePaise: rs(135_000),
  base: { catering: meal("FOOD_SERVING", 10, 300), services: [] },
  perPlateOffsetPaise: 0,
  discounts: [],
  ...over,
});
const customise = (catering: CateringSelection, over: Partial<PricingSelection> = {}): PricingSelection => ({
  guests: catering.guests,
  today: TODAY,
  catering,
  ...over,
});
const lines = (r: PriceResult) => Object.fromEntries(r.lines.map((l) => [l.kind, l.amountPaise]));
const run = (catering: CateringSelection, p = pkg(), config: PricingConfig = testConfig(), over: Partial<PricingSelection> = {}) =>
  pricePackage(config, p, customise(catering, { services: p.base.services, ...over }));

describe("required cases (§9.7)", () => {
  it("12: four more items and 50 more guests", () => {
    const r = run(meal("FOOD_SERVING", 14, 350));
    expect(lines(r)).toEqual({ package_base: rs(135_000), package_menu: rs(30_000), package_guests: rs(28_000) });
    expect(r).toMatchObject({ status: "PRICED", totalPaise: rs(193_000) });
  });

  it("13: also changed to Complete", () => {
    const r = run(meal("COMPLETE", 14, 350));
    expect(lines(r)).toEqual({
      package_base: rs(135_000),
      package_menu: rs(30_000),
      package_type: rs(21_000),
      package_guests: rs(31_500),
    });
    expect(r.totalPaise).toBe(rs(217_500));
  });
});

describe("a package that was not changed", () => {
  it("costs exactly its base price, also with a special rate, missing rates or business-wide offers", () => {
    const config = testConfig();
    expect(run(pkg().base.catering).totalPaise).toBe(rs(135_000));
    expect(run(pkg().base.catering, pkg({ perPlateOffsetPaise: rs(-37) })).totalPaise).toBe(rs(135_000));
    config.catering.types.FOOD_SERVING.cells = [];
    config.discounts = [
      { id: "o", name: { en: "", bn: "" }, kind: "percent", valueBp: 1000, valuePaise: null, capPaise: null, minOrderPaise: null, validFrom: null, validTo: null, eventTypeIds: [] },
    ];
    expect(run(pkg().base.catering, pkg(), config)).toMatchObject({ status: "PRICED", totalPaise: rs(135_000), issues: [] });
  });
  it("has no price while the owner has set none", () => {
    expect(run(pkg().base.catering, pkg({ basePricePaise: null }))).toMatchObject({ status: "ON_REQUEST", totalPaise: null });
  });
});

describe("customising", () => {
  it("puts premium dishes on their own line (D-032)", () => {
    const r = run(meal("FOOD_SERVING", menuOf(9, "premium60"), 300));
    expect(lines(r)).toEqual({ package_base: rs(135_000), package_premium: rs(18_000) });
  });

  it("fewer guests cost less", () => {
    expect(lines(run(meal("FOOD_SERVING", 10, 250)))).toMatchObject({ package_guests: rs(-23_000) });
  });

  it("carries the special rate to every plate (D-033)", () => {
    const config = testConfig();
    const offset = packageOffset(config, pkg().base.catering, rs(450))!;
    expect(offset).toBe(rs(-10));
    const r = run(meal("FOOD_SERVING", 14, 350), pkg({ perPlateOffsetPaise: offset }), config);
    expect(lines(r)).toMatchObject({ package_menu: rs(30_000), package_guests: rs(27_500) });
    config.catering.types.FOOD_SERVING.cells = [];
    expect(packageOffset(config, pkg().base.catering, rs(450)), "no rate to compare with").toBeNull();
  });

  it("adds, removes and changes services, extras and counters", () => {
    const base = pkg({
      base: {
        catering: meal("FOOD_SERVING", 10, 300),
        services: [
          { serviceId: "mandap", required: false },
          { serviceId: "photo", ruleId: "hour", qty: 4, required: false },
        ],
      },
    });
    const r = run(meal("FOOD_SERVING", menuOf(10, "fuchka"), 300, "utensils_crockery"), base, testConfig(), {
      services: [{ serviceId: "photo", ruleId: "hour", qty: 6 }, { serviceId: "gifts" }],
      zoneId: "A",
    });
    expect(r.lines.map((l) => [l.kind, l.name?.en ?? l.component, l.amountPaise])).toEqual([
      ["package_base", null, rs(135_000)],
      ["counter", "fuchka", rs(6000)],
      ["package_added", "utensils_crockery", rs(4500)],
      ["package_added", "Return gifts", rs(15_500)],
      ["package_removed", "Mandap", rs(-25_000)],
      ["package_quantity", "Photography", rs(3000)],
      ["transport", "Zone A", rs(2000)],
    ]);
    expect(r.totalPaise).toBe(rs(141_000));
  });

  it("keeps a required service and says so", () => {
    const base = pkg({ base: { catering: meal("FOOD_SERVING", 10, 300), services: [{ serviceId: "mandap", required: true }] } });
    const r = run(base.base.catering, base, testConfig(), { services: [] });
    expect(r).toMatchObject({ totalPaise: rs(135_000), issues: [{ code: "REQUIRED_SERVICE", ref: "mandap" }] });
  });

  it("per-person services follow the guest count", () => {
    const base = pkg({ base: { catering: meal("FOOD_SERVING", 10, 300), services: [{ serviceId: "gifts", required: false }] } });
    expect(lines(run(meal("FOOD_SERVING", 10, 310), base))).toMatchObject({ package_guests: rs(4600 + 500) });
  });

  it("applies the package's own offer to the whole package", () => {
    const offer = { id: "o", name: { en: "Opening", bn: "" }, kind: "percent" as const, valueBp: 1000, valuePaise: null, capPaise: null, minOrderPaise: null, validFrom: null, validTo: null, eventTypeIds: [] };
    expect(run(pkg().base.catering, pkg({ discounts: [offer] })).totalPaise).toBe(rs(121_500));
  });
});

describe("missing prices", () => {
  it("no total when the plate rate for the change is missing", () => {
    const config = testConfig();
    config.catering.types.FOOD_SERVING.cells = config.catering.types.FOOD_SERVING.cells.filter((c) => c.itemSlabKey !== "i3");
    expect(run(meal("FOOD_SERVING", 14, 300), pkg(), config)).toMatchObject({ status: "ON_REQUEST", totalPaise: null });
  });

  it("still finds the whole difference when only a step in between has no rate", () => {
    const config = testConfig();
    config.catering.types.FOOD_SERVING.cells = config.catering.types.FOOD_SERVING.cells.filter((c) => c.itemSlabKey !== "i3");
    const r = run(meal("COMPLETE", 14, 300), pkg(), config);
    expect(lines(r)).toEqual({ package_base: rs(135_000), package_type: rs(51_000) });
    expect(r.status).toBe("PRICED");
  });

  it("lists added things without a price, and removed ones whose saving is unknown", () => {
    const base = pkg({ base: { catering: meal("FOOD_SERVING", 10, 300), services: [{ serviceId: "unpriced", required: false }] } });
    const r = run(meal("FOOD_SERVING", menuOf(9, "premiumUnpriced"), 300), base, testConfig(), { services: [] });
    expect(r).toMatchObject({ status: "PARTIAL", totalPaise: rs(135_000) });
    expect(r.lines.filter((l) => l.amountPaise === null).map((l) => l.name!.en).sort()).toEqual(["Lighting", "premiumUnpriced"]);
  });

  it("an unpriced dish that stays in the package matters only when the guest count changes", () => {
    const base = pkg({ base: { catering: meal("FOOD_SERVING", menuOf(9, "premiumUnpriced"), 300), services: [] } });
    expect(run(base.base.catering, base).status).toBe("PRICED");
    expect(run({ ...base.base.catering, guests: 320 }, base).status).toBe("PARTIAL");
  });
});

it("never changes the package itself (PKG-06)", () => {
  const freeze = <T>(value: T): T => {
    if (typeof value === "object" && value !== null) Object.values(Object.freeze(value)).forEach(freeze);
    return value;
  };
  const template = freeze(pkg());
  const config = freeze(testConfig());
  const before = JSON.stringify(template);
  run(meal("COMPLETE", menuOf(14, "premium60", "fuchka"), 350, "buffet_setup"), template, config);
  expect(JSON.stringify(template)).toBe(before);
});
