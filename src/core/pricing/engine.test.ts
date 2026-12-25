import { describe, expect, it } from "vitest";
import { price } from "./engine";
import { menuOf, meal, rs, testConfig } from "./test-config";
import type { Discount, LineKind, OwnerAdjustments, PriceResult, PricingConfig, PricingSelection } from "./types";

const TODAY = "2026-06-01";
const select = (over: Partial<PricingSelection>): PricingSelection => ({ guests: over.catering?.guests ?? 100, today: TODAY, ...over });
const run = (over: Partial<PricingSelection>, config: PricingConfig = testConfig(), owner?: OwnerAdjustments) =>
  price(config, select(over), owner);
const amount = (r: PriceResult, kind: LineKind) => r.lines.filter((l) => l.kind === kind).map((l) => l.amountPaise);
const issues = (r: PriceResult) => r.issues.map((i) => i.code);

const offer = (over: Partial<Discount>): Discount => ({
  id: "offer",
  name: { en: "Offer", bn: "ছাড়" },
  kind: "percent",
  valueBp: 500,
  valuePaise: null,
  capPaise: null,
  minOrderPaise: null,
  validFrom: null,
  validTo: null,
  eventTypeIds: [],
  ...over,
});

describe("required cases (§9.7)", () => {
  it("1: Food Only, 10 items, 300 guests", () => {
    const r = run({ catering: meal("FOOD_ONLY", 10, 300) });
    expect(r).toMatchObject({ status: "PRICED", totalPaise: rs(114_000), version: "C1.P1", included: [] });
    expect(r.catering).toMatchObject({ perPlatePaise: rs(380), itemCount: 10, foodSubtotalPaise: rs(114_000), serving: "none" });
    expect(amount(r, "serving")).toEqual([]);
  });

  it("2: four more items", () => {
    const r = run({ catering: meal("FOOD_ONLY", 14, 300) });
    expect(r.catering!.perPlatePaise).toBe(rs(480));
    expect(r.totalPaise).toBe(rs(144_000));
  });

  it("3: the same as Food + Serving, serving included", () => {
    const r = run({ catering: meal("FOOD_SERVING", 14, 300) });
    expect(r.catering).toMatchObject({ perPlatePaise: rs(560), serving: "included" });
    expect(r.included).toContain("serving_staff");
    expect(amount(r, "serving")).toEqual([]);
    expect(r.totalPaise).toBe(rs(168_000));
  });

  it("4: the same as Complete", () => {
    const r = run({ catering: meal("COMPLETE", 14, 300) });
    expect(r.catering!.perPlatePaise).toBe(rs(630));
    expect(r.totalPaise).toBe(rs(189_000));
  });

  it("5: the same as Serving Only with buffet and utensils", () => {
    const r = run({ catering: meal("SERVING_ONLY", 14, 300, "buffet_setup", "utensils_crockery") });
    expect(r.catering).toMatchObject({ foodSubtotalPaise: 0, serving: "charged", itemCount: 14 });
    expect(amount(r, "food")).toEqual([]);
    expect(amount(r, "serving")).toEqual([rs(24_000)]);
    expect(amount(r, "component")).toEqual([rs(5000), rs(4500)]);
    expect(r).toMatchObject({ status: "PRICED", totalPaise: rs(33_500) });
  });

  it("6: serving staff, one per 25 guests", () => {
    const r = run({ catering: meal("FOOD_ONLY", 14, 300, "serving_staff") });
    expect(r.lines.find((l) => l.component === "serving_staff")).toMatchObject({ qty: 12, unitPaise: rs(800), amountPaise: rs(9600) });
    expect(r.totalPaise).toBe(rs(153_600));
  });

  it("7: Food Only, 8 items, 50 guests", () => {
    expect(run({ catering: meal("FOOD_ONLY", 8, 50) }).totalPaise).toBe(rs(20_000));
  });

  it("8: Complete with two premium dishes, a fuchka counter and a capped discount", () => {
    const config = { ...testConfig(), discounts: [offer({ capPaise: rs(20_000) })] };
    const r = run({ catering: meal("COMPLETE", menuOf(16, "premium60", "premium40", "fuchka"), 800) }, config);
    expect(r.catering).toMatchObject({ itemCount: 18, premiumCount: 2, tableRatePaise: rs(710), perPlatePaise: rs(810), foodSubtotalPaise: rs(648_000) });
    expect(amount(r, "counter")).toEqual([rs(6000)]);
    expect(amount(r, "discount")).toEqual([rs(-20_000)]);
    expect(r.totalPaise).toBe(rs(634_000));
    expect(r.included, "a charged counter is not also called included").not.toContain("additional_counters");
  });

  it("9: a zone without a transport price", () => {
    const r = run({ catering: meal("FOOD_ONLY", 10, 300), zoneId: "B" });
    expect(r).toMatchObject({ status: "PARTIAL", totalPaise: rs(114_000) });
    expect(r.lines.filter((l) => l.amountPaise === null).map((l) => l.kind)).toEqual(["transport"]);
  });

  it("10 and 11: guest slab boundaries", () => {
    const total = (guests: number) => run({ catering: meal("FOOD_ONLY", 10, guests) }).totalPaise;
    expect([199, 200, 100, 500].map(total)).toEqual([rs(79_600), rs(76_000), rs(40_000), rs(180_000)]);
  });
});

describe("item count (IMP-03, IMP-04, MENU-02, D-030)", () => {
  const count = (menu: Parameters<typeof meal>[1]) => run({ catering: meal("FOOD_ONLY", menu, 100) }).catering!.itemCount;

  it("counts a slot once whatever is chosen or served in it", () => {
    expect(count([{ key: "a", rule: "alternatives", dishIds: ["d1", "d2", "d3"] }, { key: "b", rule: "choose_one", dishIds: ["d4"] }])).toBe(2);
  });

  it("leaves out dishes the owner switched off, unless another served dish counts", () => {
    expect(count(menuOf(6, "water"))).toBe(6);
    expect(count([{ key: "a", rule: "alternatives", dishIds: ["water", "d1"] }])).toBe(1);
  });

  it("leaves out slots without a choice and dishes that are gone, and says which", () => {
    const r = run({ catering: meal("FOOD_ONLY", [...menuOf(2, "gone"), { key: "x", rule: "choose_one", dishIds: [] }], 100) });
    expect(r.catering!.itemCount).toBe(2);
    expect(r.issues).toEqual([{ code: "ITEM_UNAVAILABLE", ref: "gone", limit: null }]);
  });

  it("charges the highest surcharge among alternatives, once", () => {
    const menu = [...menuOf(5), { key: "p", rule: "alternatives" as const, dishIds: ["premium40", "premium60", "d9"] }];
    const r = run({ catering: meal("FOOD_ONLY", menu, 100) });
    expect(r.catering).toMatchObject({ itemCount: 6, premiumCount: 1, perPlatePaise: rs(360) });
    expect(r.lines.filter((l) => l.kind === "premium").map((l) => [l.name!.en, l.amountPaise])).toEqual([["premium60", rs(6000)]]);
  });
});

describe("missing prices are never 0 and never a neighbour's (PRC-05)", () => {
  const without = (type: "FOOD_ONLY" | "SERVING_ONLY", itemSlabKey: string, any?: number): PricingConfig => {
    const config = testConfig();
    const cells = config.catering.types[type].cells.map((c) =>
      c.itemSlabKey === itemSlabKey ? { ...c, sellingPaise: null } : c,
    );
    if (any !== undefined) cells.push({ itemSlabKey: "ANY", guestSlabKey: "g1", sellingPaise: rs(any) });
    config.catering.types[type].cells = cells;
    return config;
  };

  it("shows no total when the main rate is empty, even next to known extras", () => {
    const r = run({ catering: meal("FOOD_ONLY", 10, 100, "buffet_setup"), services: [{ serviceId: "mandap" }] }, without("FOOD_ONLY", "i2"));
    expect(r).toMatchObject({ status: "ON_REQUEST", totalPaise: null, hints: [] });
    expect(r.catering).toMatchObject({ perPlatePaise: null, foodSubtotalPaise: null });
  });

  it("uses the 'any item count' price only when the exact cell is empty", () => {
    expect(run({ catering: meal("FOOD_ONLY", 10, 100) }, without("FOOD_ONLY", "i2", 333)).totalPaise).toBe(rs(33_300));
    expect(run({ catering: meal("FOOD_ONLY", 3, 100) }, without("FOOD_ONLY", "i2", 333)).totalPaise).toBe(rs(30_000));
  });

  it("a rate of 0 is a price, an empty one is not", () => {
    const config = without("FOOD_ONLY", "i2", 0);
    expect(run({ catering: meal("FOOD_ONLY", 10, 100) }, config)).toMatchObject({ status: "PRICED", totalPaise: 0 });
  });

  it("lists a premium dish or counter without a price and adds up the rest", () => {
    const r = run({ catering: meal("FOOD_ONLY", menuOf(8, "premiumUnpriced", "premium0", "counterUnpriced"), 100) });
    expect(r).toMatchObject({ status: "PARTIAL", totalPaise: rs(40_000) });
    expect(r.catering).toMatchObject({ itemCount: 10, perPlatePaise: null, tableRatePaise: rs(400) });
    expect(r.lines.filter((l) => l.amountPaise === null).map((l) => l.name!.en)).toEqual(["premiumUnpriced", "counterUnpriced"]);
    expect(r.lines.find((l) => l.name?.en === "premium0")!.amountPaise).toBe(0);
  });

  it("services alone: on request when none has a price, partial when some have", () => {
    expect(run({ services: [{ serviceId: "unpriced" }] })).toMatchObject({ status: "ON_REQUEST", totalPaise: null });
    expect(run({ services: [{ serviceId: "unpriced" }, { serviceId: "mandap" }] })).toMatchObject({ status: "PARTIAL", totalPaise: rs(25_000) });
  });

  it("an empty selection has no price", () => {
    expect(run({})).toMatchObject({ status: "ON_REQUEST", totalPaise: null, lines: [], issues: [{ code: "NOTHING_SELECTED" }] });
    expect(issues(run({ catering: meal("FOOD_ONLY", 0, 100) }))).toEqual(["EMPTY_MENU"]);
  });
});

describe("catering types (§9.3)", () => {
  it("Serving Only can never charge for food, whatever the menu holds", () => {
    const r = run({ catering: meal("SERVING_ONLY", menuOf(3, "premium60", "premiumUnpriced", "fuchka"), 100) });
    expect(r.lines.map((l) => l.kind)).toEqual(["serving"]);
    expect(r).toMatchObject({ status: "PRICED", totalPaise: rs(9000) });
  });

  it("Food Only never has serving unless the customer adds it, even if a setting says so", () => {
    const config = testConfig();
    config.catering.types.FOOD_ONLY.components.serving_staff.mode = "included";
    const plain = run({ catering: meal("FOOD_ONLY", 10, 100) }, config);
    expect(plain.included).toEqual([]);
    expect(plain.catering!.serving).toBe("none");
    expect(run({ catering: meal("FOOD_ONLY", 10, 100, "serving_staff") }, config)).toMatchObject({ totalPaise: rs(43_200), catering: { serving: "charged" } });
  });

  it("Food + Serving charged separately shows an amount instead of 'included', never both", () => {
    const config = testConfig();
    config.catering.types.FOOD_SERVING.servingMode = "separate";
    const r = run({ catering: meal("FOOD_SERVING", 14, 300, "serving_staff") }, config);
    expect(r.catering!.serving).toBe("charged");
    expect(r.included).not.toContain("serving_staff");
    expect(amount(r, "serving")).toEqual([rs(9600)]);
    expect(amount(r, "component"), "adding staff by hand does not charge it twice").toEqual([]);
    config.catering.types.FOOD_SERVING.components.serving_staff.rule = { type: "ON_REQUEST", sellingPaise: null };
    expect(run({ catering: meal("FOOD_SERVING", 14, 300) }, config)).toMatchObject({ status: "PARTIAL", totalPaise: rs(168_000) });
  });

  it("an extra that the type already includes costs nothing more; one it does not offer is reported", () => {
    const config = testConfig();
    config.catering.types.FOOD_ONLY.components.cleanup.mode = "not_offered";
    expect(run({ catering: meal("COMPLETE", 14, 300, "buffet_setup") }).totalPaise).toBe(rs(189_000));
    const r = run({ catering: meal("FOOD_ONLY", 10, 300, "cleanup") }, config);
    expect(r).toMatchObject({ totalPaise: rs(114_000), issues: [{ code: "COMPONENT_NOT_OFFERED", ref: "cleanup" }] });
  });

  it("a type the owner switched off has no price", () => {
    const config = testConfig();
    config.catering.types.COMPLETE.enabled = false;
    expect(run({ catering: meal("COMPLETE", 14, 300) }, config)).toMatchObject({ status: "ON_REQUEST", issues: [{ code: "TYPE_NOT_OFFERED" }] });
  });
});

describe("transport (§9.4)", () => {
  it("adds the zone's price once", () => {
    expect(run({ catering: meal("FOOD_ONLY", 10, 300, "transport"), zoneId: "A" })).toMatchObject({ status: "PRICED", totalPaise: rs(116_000) });
    expect(run({ services: [{ serviceId: "mandap" }], zoneId: "A" }).totalPaise).toBe(rs(27_000));
  });
  it("is part of the rate where the type includes it", () => {
    const r = run({ catering: meal("COMPLETE", 14, 300), zoneId: "B" });
    expect(r).toMatchObject({ status: "PRICED", totalPaise: rs(189_000) });
    expect(r.included).toContain("transport");
  });
  it("reports a zone that no longer exists", () => {
    expect(run({ catering: meal("FOOD_ONLY", 10, 300), zoneId: "Z" })).toMatchObject({ status: "PARTIAL", issues: [{ code: "ITEM_UNAVAILABLE", ref: "Z" }] });
  });
});

describe("services (SRV-04 to SRV-07)", () => {
  it("uses the default price, or the one that was chosen", () => {
    const r = run({ services: [{ serviceId: "photo" }, { serviceId: "photo", ruleId: "hour", qty: 6 }] });
    expect(r.lines.map((l) => [l.qty, l.unitPaise, l.amountPaise])).toEqual([[1, rs(12_000), rs(12_000)], [6, rs(1500), rs(9000)]]);
    expect(new Set(r.lines.map((l) => l.id)).size, "each line has its own id").toBe(2);
  });
  it("shows additional charges as their own line, and only when the price is known", () => {
    const r = run({ guests: 40, services: [{ serviceId: "gifts" }] });
    expect(r.lines.map((l) => [l.kind, l.name!.en, l.amountPaise])).toEqual([["service", "Return gifts", rs(2000)], ["service_extra", "Delivery", rs(500)]]);
    const config = testConfig();
    config.services.gifts!.rules = [{ ...config.services.gifts!.rules[0]!, sellingPaise: null }];
    expect(run({ services: [{ serviceId: "gifts" }] }, config)).toMatchObject({ status: "ON_REQUEST" });
  });
  it("reports archived services and quantities outside the limits", () => {
    const r = run({ services: [{ serviceId: "old" }, { serviceId: "photo", qty: 4 }, { serviceId: "photo", ruleId: "nope" }, { serviceId: "mandap" }] });
    expect(r.issues).toEqual([
      { code: "ITEM_UNAVAILABLE", ref: "old", limit: null },
      { code: "ABOVE_MAXIMUM", ref: "photo", limit: 3 },
      { code: "ITEM_UNAVAILABLE", ref: "photo", limit: null },
    ]);
    expect(r).toMatchObject({ status: "PARTIAL", totalPaise: rs(25_000) });
  });
});

describe("bad numbers (PTEST-08)", () => {
  it.each([0, -5, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 100_001])("guest count %s gives an issue, not a price", (guests) => {
    const r = run({ catering: meal("FOOD_ONLY", 10, guests), guests: 100 });
    expect(r).toMatchObject({ status: "ON_REQUEST", totalPaise: null });
    expect(issues(r)).toEqual(["INVALID_GUESTS"]);
  });
  it.each([0, -1, 2.5, 1e9])("quantity %s gives an issue, not a price", (qty) => {
    const r = run({ services: [{ serviceId: "photo", ruleId: "hour", qty }, { serviceId: "mandap" }] });
    expect(r).toMatchObject({ status: "PARTIAL", totalPaise: rs(25_000), issues: [{ code: "INVALID_QUANTITY" }] });
  });
  it("very large but allowed numbers stay exact", () => {
    expect(run({ catering: meal("COMPLETE", 30, 100_000) }).totalPaise).toBe(rs(810) * 100_000);
  });
});

describe("discounts (D-033, §9.4)", () => {
  const total = (discounts: Discount[], over: Partial<PricingSelection> = {}, owner?: OwnerAdjustments) =>
    run({ catering: meal("FOOD_ONLY", 10, 300), ...over }, { ...testConfig(), discounts }, owner).totalPaise;
  const full = rs(114_000);

  it("applies only the best one", () => {
    expect(total([offer({ id: "a" }), offer({ id: "b", kind: "fixed", valueBp: null, valuePaise: rs(9000) })])).toBe(full - rs(9000));
  });
  it("respects dates, minimum order and event types", () => {
    expect(total([offer({ validFrom: "2026-06-02" })])).toBe(full);
    expect(total([offer({ validTo: "2026-05-31" })])).toBe(full);
    expect(total([offer({ validFrom: TODAY, validTo: TODAY })])).toBe(full - rs(5700));
    expect(total([offer({ minOrderPaise: full + 1 })])).toBe(full);
    expect(total([offer({ minOrderPaise: full })])).toBe(full - rs(5700));
    expect(total([offer({ eventTypeIds: ["wedding"] })])).toBe(full);
    expect(total([offer({ eventTypeIds: ["wedding"] })], { eventTypeId: "wedding" })).toBe(full - rs(5700));
  });
  it("never makes the total negative", () => {
    const huge = offer({ kind: "fixed", valueBp: null, valuePaise: rs(9_999_999) });
    expect(total([huge])).toBe(0);
    expect(total([huge], {}, { discount: { name: { en: "Extra", bn: "" }, kind: "percent", valueBp: 5000 } })).toBe(0);
  });
  it("adds the owner's own discount after the offer, and the offer can be left out", () => {
    const mine = { name: { en: "For a regular", bn: "" }, kind: "percent" as const, valueBp: 1000 };
    expect(total([offer({})], {}, { discount: mine })).toBe(rs(114_000 - 5700 - 10_830));
    expect(total([offer({})], {}, { discount: mine, noAutomaticDiscount: true })).toBe(rs(102_600));
  });
});

describe("tax and rounding (D-034, D-036)", () => {
  const taxed = (rateBp: number, pricesIncludeTax: boolean, over: Partial<PricingConfig> = {}) => ({
    ...testConfig(),
    tax: { enabled: true, rateBp, pricesIncludeTax, label: { en: "GST", bn: "জিএসটি" } },
    ...over,
  });
  it("is off unless the owner turns it on", () => {
    expect(amount(run({ catering: meal("FOOD_ONLY", 10, 300) }), "tax")).toEqual([]);
  });
  it("is added on the discounted amount as its own line", () => {
    const r = run({ catering: meal("FOOD_ONLY", 10, 300) }, taxed(500, false, { discounts: [offer({ kind: "fixed", valueBp: null, valuePaise: rs(14_000) })] }));
    expect(amount(r, "tax")).toEqual([rs(5000)]);
    expect(r).toMatchObject({ totalPaise: rs(105_000), includedTaxPaise: null });
  });
  it("is only stated when prices already contain it", () => {
    const r = run({ services: [{ serviceId: "mandap" }] }, taxed(2500, true));
    expect(r).toMatchObject({ totalPaise: rs(25_000), includedTaxPaise: rs(5000) });
    expect(amount(r, "tax")).toEqual([]);
  });
  it("rounds only the final total, as its own line", () => {
    const r = run({ guests: 1, services: [{ serviceId: "gifts" }] }, taxed(333, false));
    expect(r.lines.map((l) => [l.kind, l.amountPaise])).toEqual([["service", 5000], ["service_extra", 50_000], ["tax", 1832], ["rounding", -32]]);
    expect(r.totalPaise).toBe(56_800);
  });
});

describe("hints (MB-09, case 10)", () => {
  const hints = (items: number, guests: number) => run({ catering: meal("FOOD_ONLY", items, guests) }).hints;
  it("says how many items keep the rate, and what the next one costs", () => {
    expect(hints(9, 50)).toEqual([{ kind: "ITEMS_LEFT", count: 1 }]);
    expect(hints(10, 50)).toEqual([{ kind: "SLAB_FULL", nextRatePaise: rs(500) }]);
    expect(hints(25, 50), "the last slab has no end").toEqual([]);
  });
  it("mentions more guests only when that costs less in total", () => {
    expect(hints(25, 199)).toEqual([{ kind: "MORE_GUESTS_CHEAPER", moreGuests: 1, ratePaise: rs(680) }]);
    expect(hints(25, 190)).toEqual([]);
  });
});

it("the owner's own lines join the breakdown; one without a price is on request", () => {
  const line = (id: string, amountPaise: number | null) => ({ id, name: { en: id, bn: id }, amountPaise });
  const owner = { lines: [line("generator", rs(3000)), line("parking", null)] };
  const r = run({ services: [{ serviceId: "mandap" }] }, testConfig(), owner);
  expect(r).toMatchObject({ status: "PARTIAL", totalPaise: rs(28_000) });
});
