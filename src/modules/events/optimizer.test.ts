import { describe, expect, it } from "vitest";
import type { LocalDate } from "@/core/dates";
import { compareBudget, type EventBudget } from "@/core/event-budget";
import type { PricingConfig } from "@/core/pricing";
import { rs, testConfig } from "@/core/pricing/test-config";
import { emptyDraft, NO_BUDGET, type PlanDraft, priceDraft } from "@/modules/menus/draft";
import { type OptimizerInput, suggestCombination, suggestSavings } from "./optimizer";

const today = "2026-12-26" as LocalDate;
const one = (id: string, i: number) => ({ key: `dish-${i + 1}`, rule: "single" as const, options: [{ menuItemId: id, isDefault: true }], note: { en: "", bn: "" } });
const plan = (dishes: string[], over: Partial<PlanDraft> = {}) =>
  emptyDraft({ catering: "open", cateringType: "COMPLETE", guests: 100, sections: dishes.length > 0 ? [{ key: "main", title: { en: "Main", bn: "" }, slots: dishes.map(one) }] : [], ...over });
const plain = (n: number) => Array.from({ length: n }, (_, i) => `d${i + 1}`);
const upTo = (rupees: number): EventBudget => ({ ...NO_BUDGET, mode: "exact", maxPaise: rs(rupees) });
const service = (serviceId: string, ruleId = "", qty: number | null = null) => ({ serviceId, ruleId, qty });

function input(draft: PlanDraft, over: Partial<OptimizerInput> = {}): OptimizerInput {
  return {
    config: testConfig(),
    draft,
    today,
    places: { categories: [], categoryOf: () => undefined },
    alternativesOf: (id) => (id === "premium60" ? ["d30", "premium40"] : id === "premium40" ? ["d31"] : []),
    undecided: () => false,
    without: (d, id) => ({ services: d.services.filter((s) => s.serviceId !== id), optionalIds: d.optionalIds.filter((x) => x !== id) }),
    ...over,
  };
}
/** The rule of §14.2: a saving is the engine's price before minus its price after, never anything else. */
function expectHonest(i: OptimizerInput) {
  const before = priceDraft(i.config, i.draft, today).totalPaise!;
  const all = suggestSavings(i);
  for (const s of all) {
    expect(s.savingPaise).toBe(before - priceDraft(i.config, { ...i.draft, ...s.part }, today).totalPaise!);
    expect(s.savingPaise).toBeGreaterThan(0);
  }
  return all;
}

describe("ways to spend less", () => {
  it("swaps a premium dish for its ordinary alternative and names the exact saving", () => {
    const all = expectHonest(input(plan(["d1", "d2", "premium60"])));
    const swap = all.find((s) => s.change.kind === "dish")!;
    expect(swap.change).toMatchObject({ from: "premium60", to: "d30" });
    expect(swap.savingPaise).toBe(rs(6000)); // ₹60 for each of 100 guests
    // The other alternative costs extra as well, so it is not offered.
    expect(all.filter((s) => s.change.kind === "dish")).toHaveLength(1);
  });

  it("goes down to the next range of the rate table with as few dishes as possible", () => {
    const fewer = expectHonest(input(plan(plain(12)))).find((s) => s.change.kind === "fewerDishes")!;
    expect(fewer.change).toMatchObject({ dishIds: ["d12", "d11"] });
    expect(fewer.savingPaise).toBe(rs(10000));
    // Four dishes too many is another menu, not a saving.
    expect(suggestSavings(input(plan(plain(14)))).some((s) => s.change.kind === "fewerDishes")).toBe(false);
  });

  it("offers a simpler kind of catering, never serving alone", () => {
    const types = expectHonest(input(plan(plain(5)))).flatMap((s) => (s.change.kind === "cateringType" ? [[s.change.type, s.savingPaise]] : []));
    expect(types).toEqual([["FOOD_ONLY", rs(15000)], ["FOOD_SERVING", rs(7000)]]);
  });

  it("proposes to leave out only what the customer marked", () => {
    const services = [service("mandap"), service("gifts")];
    expect(suggestSavings(input(plan([], { services }))).filter((s) => s.change.kind === "service")).toEqual([]);
    const all = expectHonest(input(plan([], { services, optionalIds: ["mandap"] })));
    expect(all.map((s) => s.change)).toEqual([{ kind: "service", serviceId: "mandap" }]);
    expect(all[0]!.savingPaise).toBe(rs(25000));
  });

  it("does not swap a price per day for one per hour", () => {
    expect(suggestSavings(input(plan([], { services: [service("photo", "", 1)] })))).toEqual([]);
    const config: PricingConfig = testConfig();
    const photo = config.services.photo!;
    config.services = { ...config.services, photo: { ...photo, rules: [...photo.rules, { ...photo.rules[0]!, id: "small", isDefault: false, sellingPaise: rs(9000) }] } };
    const all = expectHonest(input(plan([], { services: [service("photo", "", 1)] }), { config }));
    expect(all.map((s) => [s.change, s.savingPaise])).toEqual([[{ kind: "variant", serviceId: "photo", ruleId: "small" }, rs(3000)]]);
  });

  it("never offers something without a price, nor counts it as a saving", () => {
    const config = testConfig();
    config.catering.types.FOOD_ONLY.cells = config.catering.types.FOOD_ONLY.cells.map((c) => ({ ...c, sellingPaise: null }));
    const all = expectHonest(input(plan(plain(5), { services: [service("unpriced")], optionalIds: ["unpriced"] }), { config }));
    expect(all.map((s) => s.change)).toEqual([{ kind: "cateringType", type: "FOOD_SERVING" }]);
  });

  it("says nothing while the plan has no price", () => {
    expect(suggestSavings(input(plan(plain(5), { guests: 0 })))).toEqual([]);
    expect(suggestSavings(input(plan([])))).toEqual([]);
  });
});

describe("several changes together", () => {
  const rich = plan([...plain(5), "premium60", "premium40"], { services: [service("mandap")], optionalIds: ["mandap"] });

  it("stops as soon as the budget is met and adds up exactly", () => {
    const before = priceDraft(testConfig(), rich, today).totalPaise!;
    const i = input({ ...rich, budget: { ...NO_BUDGET, mode: "exact", maxPaise: before - rs(9000) } });
    const both = suggestCombination(i)!;
    expect(both.changes.map((c) => c.kind)).toEqual(["dish", "dish"]);
    expect(both.savingPaise).toBe(rs(10000));
    expect(priceDraft(i.config, { ...i.draft, ...both.part }, today).totalPaise).toBe(before - both.savingPaise);
    expect(both.answer).toMatchObject({ state: "within", left: rs(1000) });
  });

  it("does not claim to fit when the budget is out of reach", () => {
    expect(suggestCombination(input({ ...rich, budget: upTo(1000) }))!.answer.state).toBe("over");
  });

  it("does not claim to fit while a price is open or something is undecided", () => {
    const open = { ...rich, services: [...rich.services, service("unpriced")], budget: upTo(60000) };
    const known = suggestCombination(input(open))!;
    expect(known.answer.state).toBe("open");
    expect(suggestCombination(input({ ...rich, budget: upTo(60000) }, { undecided: () => true }))!.answer.state).toBe("open");
  });

  it("is silent without a budget, inside it, and when one change is enough", () => {
    expect(suggestCombination(input(rich))).toBeNull();
    expect(suggestCombination(input({ ...rich, budget: upTo(900000) }))).toBeNull();
    const before = priceDraft(testConfig(), rich, today).totalPaise!;
    expect(suggestCombination(input({ ...rich, budget: { ...NO_BUDGET, mode: "exact", maxPaise: before - rs(100) } }))).toBeNull();
  });

  it("holds for many plans: honest savings, and never 'within' unless the engine says so", () => {
    for (let n = 1; n <= 24; n += 1) {
      for (const guests of [50, 100, 300, 500, 800]) {
        const i = input(plan([...plain(n), "premium60"], { guests, services: [service("mandap"), service("gifts")], optionalIds: ["gifts"], budget: upTo(guests * 400) }));
        expectHonest(i);
        const both = suggestCombination(i);
        if (!both) continue;
        const after = { ...i.draft, ...both.part };
        expect(both.answer).toEqual(compareBudget(after.budget, guests, priceDraft(i.config, after, today), false));
      }
    }
  });
});