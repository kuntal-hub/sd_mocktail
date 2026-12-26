import { describe, expect, it, vi } from "vitest";
import { estimatedMargin } from "../finance";
import { sum } from "../money";
import { quotationCosts } from "./cost";
import { advanceOf, compareQuotationLines, priceQuotation } from "./quotation";
import { meal, rs, testConfig } from "./test-config";
import type { PackageForPricing, PricingSelection } from "./types";

vi.mock("server-only", () => ({}));

const today = "2026-12-25";
const name = (en: string) => ({ en, bn: en });
const selection: PricingSelection = { guests: 100, today, catering: meal("FOOD_ONLY", 10, 100), services: [{ serviceId: "photo" }] };
const known = (lines: { amountPaise: number | null }[]) => sum(lines.map((l) => l.amountPaise ?? 0));

describe("priceQuotation (QT-02, QT-05)", () => {
  it("starts from the engine's lines", () => {
    const q = priceQuotation(testConfig(), selection);
    expect(q.lines.map((l) => [l.id, l.amountPaise])).toEqual([
      ["food", rs(40_000)],
      ["service:photo:day", rs(12_000)],
    ]);
    expect(q).toMatchObject({ ready: true, overridden: [], missing: [], totals: { grossPaise: rs(52_000), discountPaise: 0, taxPaise: 0, totalPaise: rs(52_000) } });
  });

  it("puts the owner's price, line and discount before tax and rounding, and the lines still add up", () => {
    const config = testConfig();
    config.tax = { enabled: true, rateBp: 500, pricesIncludeTax: false, label: name("GST") };
    const q = priceQuotation(config, selection, {
      overrides: { "service:photo:day": rs(10_000), "service:gone:x": rs(1) },
      lines: [{ id: "gate", name: name("Flower gate"), amountPaise: rs(1_500) }],
      discount: { name: name("Family"), kind: "percent", valueBp: 1000 },
    });
    expect(q.overridden).toEqual(["service:photo:day"]);
    expect(q.lines.find((l) => l.id === "service:photo:day")).toMatchObject({ amountPaise: rs(10_000), unitPaise: null });
    expect(q.totals).toEqual({ grossPaise: rs(53_818), discountPaise: rs(5_150), taxPaise: 231_750, totalPaise: rs(48_668) });
    expect(known(q.lines)).toBe(q.totals!.totalPaise);
  });

  it("is not ready while a price is missing, and the owner's own price makes it ready", () => {
    const config = testConfig();
    const picked = { ...selection, services: [{ serviceId: "unpriced" }] };
    const q = priceQuotation(config, picked);
    expect(q).toMatchObject({ ready: false, missing: ["service:unpriced"], totals: { totalPaise: rs(40_000) } });
    expect(priceQuotation(config, picked, { overrides: { "service:unpriced": rs(3_000) } })).toMatchObject({ ready: true, totals: { totalPaise: rs(43_000) } });
    // Zero is a price the owner may give; a missing one is not zero.
    expect(priceQuotation(config, picked, { overrides: { "service:unpriced": 0 } })).toMatchObject({ ready: true, missing: [] });
  });

  it("lets the owner go below a customer's minimum, but never sells what is not there", () => {
    const config = testConfig();
    const few = { ...selection, services: [{ serviceId: "photo", qty: 5 }] };
    expect(priceQuotation(config, few).ready).toBe(false);
    const own = priceQuotation(config, few, { overrides: { "service:photo:day": rs(50_000) } });
    expect(own).toMatchObject({ ready: true, issues: [] });
    const gone = priceQuotation(config, { ...selection, services: [{ serviceId: "gone" }] }, { overrides: { "service:gone": rs(1) } });
    expect(gone.ready).toBe(false);
    expect(priceQuotation(config, { guests: 100, today })).toMatchObject({ ready: false, totals: null });
  });

  it("can consist of the owner's lines only", () => {
    const q = priceQuotation(testConfig(), { guests: 50, today }, { lines: [{ id: "a", name: name("Consulting"), amountPaise: rs(900) }] });
    expect(q).toMatchObject({ ready: true, totals: { totalPaise: rs(900) } });
  });
});

describe("from a package (§9.6)", () => {
  const pkg: PackageForPricing = {
    id: "pkg",
    basePricePaise: rs(135_000),
    base: { catering: meal("FOOD_SERVING", 10, 300), services: [{ serviceId: "photo", required: false }] },
    perPlateOffsetPaise: 0,
    discounts: [],
  };
  const pick = (over: Partial<PricingSelection> = {}): PricingSelection => ({ guests: 300, today, catering: pkg.base.catering, services: pkg.base.services, ...over });
  const offer = { id: "o", name: name("Offer"), kind: "percent" as const, valueBp: 1000, valuePaise: null, capPaise: null, minOrderPaise: null, validFrom: null, validTo: null, eventTypeIds: [] };

  it("starts at the base price and takes only the package's own offers", () => {
    const config = testConfig();
    config.discounts = [offer];
    expect(priceQuotation(config, pick(), {}, pkg)).toMatchObject({ ready: true, totals: { totalPaise: rs(135_000), discountPaise: 0 } });
    expect(priceQuotation(config, pick(), {}, { ...pkg, discounts: [offer] }).totals).toMatchObject({ grossPaise: rs(135_000), discountPaise: rs(13_500) });
    const own = priceQuotation(config, pick(), { overrides: { package_base: rs(120_000) } }, pkg);
    expect(own).toMatchObject({ overridden: ["package_base"], totals: { totalPaise: rs(120_000) } });
  });

  it("is not ready when the rate for the change is missing, instead of leaving the change out", () => {
    const config = testConfig();
    config.catering.types.FOOD_SERVING.cells = [];
    const more = pick({ guests: 350, catering: meal("FOOD_SERVING", 10, 350) });
    const q = priceQuotation(config, more, {}, pkg);
    expect(q).toMatchObject({ ready: false, missing: ["package_guests"] });
    expect(priceQuotation(config, more, { overrides: { package_guests: rs(20_000) } }, pkg)).toMatchObject({ ready: true, totals: { totalPaise: rs(155_000) } });
  });

  it("puts the cost of everything inside the package on the package's line, and counts nothing twice", () => {
    const config = testConfig();
    const costs = testConfig();
    const picked = pick({ guests: 350, catering: meal("FOOD_SERVING", 10, 350), services: [...pkg.base.services, { serviceId: "mandap" }] });
    const q = priceQuotation(config, picked, {}, pkg);
    const result = quotationCosts(costs, picked, q.lines);
    const all = sum(priceQuotation(costs, picked).lines.map((l) => l.amountPaise ?? 0));
    expect(result).toMatchObject({ complete: true, knownPaise: all });
    const of = (id: string) => result.lines.find((l) => l.id.startsWith(id))?.paise;
    expect([of("package_guests"), of("service:mandap")]).toEqual([0, rs(25_000)]);
    expect(of("package_base")).toBe(all - rs(25_000));
    // One cost inside that is not known makes the whole package "not known", never cheaper.
    costs.services.photo!.rules = costs.services.photo!.rules.map((r) => ({ ...r, sellingPaise: null }));
    const missing = quotationCosts(costs, picked, q.lines);
    expect(missing.lines.find((l) => l.id === "package_base")!.paise).toBeNull();
    expect(missing.complete).toBe(false);
    expect(quotationCosts(costs, picked, q.lines, { package_base: rs(90_000) })).toMatchObject({ complete: true, knownPaise: rs(115_000) });
  });
});

describe("costs and margin (QT-04)", () => {
  it("uses the owner's cost first, then the catalogue's, and says when one is missing", () => {
    const costs = testConfig();
    costs.catering.types.FOOD_ONLY.cells = costs.catering.types.FOOD_ONLY.cells.map((c) => ({ ...c, sellingPaise: rs(250) }));
    costs.services.photo!.rules = costs.services.photo!.rules.map((r) => ({ ...r, sellingPaise: null }));
    const q = priceQuotation(testConfig(), selection);
    expect(quotationCosts(costs, selection, q.lines)).toMatchObject({ knownPaise: rs(25_000), complete: false });
    const own = quotationCosts(costs, selection, q.lines, { "service:photo:day": rs(9_000) });
    expect(own).toMatchObject({ knownPaise: rs(34_000), complete: true });
    expect(estimatedMargin({ totalPaise: rs(52_000), taxPaise: 0 }, own.knownPaise)).toEqual({ marginPaise: rs(18_000), marginBp: 3462 });
    expect(estimatedMargin({ totalPaise: 0, taxPaise: 0 }, 100)).toEqual({ marginPaise: -100, marginBp: null });
  });
});

describe("advance and comparison", () => {
  it("rounds a share to whole rupees and never asks for more than the total", () => {
    expect(advanceOf(rs(1_001), { kind: "percent", bp: 3000 })).toBe(rs(300));
    expect(advanceOf(rs(500), { kind: "fixed", paise: rs(900) })).toBe(rs(500));
  });

  it("marks what was added, removed and changed", () => {
    const line = (id: string, amountPaise: number | null, qty: number | null = null) => ({ id, amountPaise, qty });
    const result = compareQuotationLines([line("a", 1), line("b", 2), line("c", 3, 10)], [line("a", 1), line("c", 3, 12), line("d", 4)]);
    expect(result.map((r) => [r.line.id, r.change])).toEqual([
      ["a", "same"],
      ["c", "changed"],
      ["d", "added"],
      ["b", "removed"],
    ]);
  });
});
