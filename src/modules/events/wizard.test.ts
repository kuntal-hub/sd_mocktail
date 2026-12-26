import { describe, expect, it } from "vitest";
import { emptyDraft, type PlanDraft } from "@/modules/menus/draft";
import { type PlanCategory, type PlanService, servicesIn, toggleCategory, undecided, visibleSteps, withoutService } from "./wizard";

const categories: PlanCategory[] = [
  { id: "food", key: "catering" },
  { id: "look", key: "decoration" },
  { id: "light", key: "lighting" },
  { id: "photo", key: "photography-videography" },
  { id: "own", key: null },
  { id: "custom", key: "custom" },
];
const services: PlanService[] = [
  { id: "counter", categoryId: "food", addOnKind: "extra_counters" },
  { id: "stage", categoryId: "look", addOnKind: "stage_decoration" },
  { id: "gifts", categoryId: "custom", addOnKind: "return_gifts" },
];
const plan = (over: Partial<PlanDraft> = {}) => emptyDraft({ catering: "none", ...over });
const pick = (serviceId: string) => ({ serviceId, ruleId: "", qty: null });
const dish = { key: "dish-1", rule: "single" as const, options: [{ menuItemId: "a", isDefault: true }], note: { en: "", bn: "" } };
const menu = [{ key: "main", title: { en: "Main", bn: "" }, slots: [dish] }];

describe("visibleSteps (§11)", () => {
  it("leaves out steps for services nobody asked for", () => {
    expect(visibleSteps(plan(), categories)).toEqual(["details", "budget", "services", "extras", "summary", "preview", "send"]);
    expect(visibleSteps(plan({ categoryIds: ["food", "light", "own"] }), categories)).toHaveLength(10);
  });
});

describe("servicesIn", () => {
  it("lists only wanted categories, also those without a service to choose", () => {
    expect(servicesIn("decoration", plan({ categoryIds: ["look", "light"] }), categories, services)).toEqual([
      { categoryId: "look", services: [services[1]] },
      { categoryId: "light", services: [] },
    ]);
    expect(servicesIn("other", plan({ categoryIds: ["photo", "own"] }), categories, services).map((g) => g.categoryId)).toEqual(["photo", "own"]);
  });
  it("offers add-ons always, and counters only with food", () => {
    expect(servicesIn("extras", plan(), categories, services).map((g) => g.categoryId)).toEqual(["custom"]);
    expect(servicesIn("extras", plan({ categoryIds: ["food"] }), categories, services).map((g) => g.categoryId)).toEqual(["food", "custom"]);
  });
});

describe("toggleCategory", () => {
  it("switches the food on and off with its category", () => {
    expect(toggleCategory(plan(), categories[0]!, services)).toMatchObject({ categoryIds: ["food"], catering: "open" });
    expect(toggleCategory(plan({ categoryIds: ["food"], catering: "open" }), categories[0]!, services)).toMatchObject({ categoryIds: [], catering: "none" });
  });
  it("takes the services of a category with it, and leaves the others", () => {
    const before = plan({ categoryIds: ["look", "custom"], services: [pick("stage"), pick("gifts")], optionalIds: ["stage", "gifts"] });
    expect(toggleCategory(before, categories[1]!, services)).toEqual({ categoryIds: ["custom"], services: [pick("gifts")], optionalIds: ["gifts"] });
  });
});

describe("undecided", () => {
  it("names what is wanted while nothing is chosen for it", () => {
    const wants = plan({ categoryIds: ["food", "look", "photo"], catering: "open" });
    expect(undecided(wants, categories, services)).toEqual(["food", "look", "photo"]);
    expect(undecided({ ...wants, sections: menu, services: [pick("stage")] }, categories, services)).toEqual(["photo"]);
  });
  it("an extra counter alone is not a menu, but serving needs none", () => {
    const wants = plan({ categoryIds: ["food"], catering: "open", services: [pick("counter")] });
    expect(undecided(wants, categories, services)).toEqual(["food"]);
    expect(undecided({ ...wants, cateringType: "SERVING_ONLY" }, categories, services)).toEqual([]);
  });
});

describe("withoutService", () => {
  it("takes the category along only when nothing of it is left, and never the food", () => {
    const draft = plan({ categoryIds: ["food", "look", "custom"], services: [pick("counter"), pick("stage"), pick("gifts")], optionalIds: ["counter", "stage"] });
    expect(withoutService(draft, "stage", categories, services)).toEqual({ services: [pick("counter"), pick("gifts")], optionalIds: ["counter"], categoryIds: ["food", "custom"] });
    expect(withoutService(draft, "counter", categories, services).categoryIds).toEqual(["food", "look", "custom"]);
  });
});
