import { describe, expect, it } from "vitest";
import type { LocalDate } from "@/core/dates";
import { rs, testConfig } from "@/core/pricing/test-config";
import { emptyDraft, type PlanDraft, priceDraft } from "@/modules/menus/draft";
import { allocate, divide } from "./division";
import type { PlanCategory, PlanService } from "./wizard";

const categories: PlanCategory[] = [{ id: "food", key: "catering" }, { id: "look", key: "decoration" }, { id: "light", key: "lighting" }, { id: "own", key: "custom" }];
const services: PlanService[] = [
  { id: "mandap", categoryId: "look", addOnKind: "mandap" },
  { id: "unpriced", categoryId: "light", addOnKind: null },
  { id: "gifts", categoryId: "own", addOnKind: "return_gifts" },
];
const pick = (serviceId: string) => ({ serviceId, ruleId: "", qty: null });
const lines = (draft: PlanDraft) => priceDraft(testConfig(), draft, "2026-12-26" as LocalDate).lines;
const plan = emptyDraft({
  catering: "open",
  guests: 100,
  categoryIds: ["food", "look", "light", "own"],
  sections: [{ key: "main", title: { en: "Main", bn: "" }, slots: [{ key: "a", rule: "single", options: [{ menuItemId: "premium60", isDefault: true }], note: { en: "", bn: "" } }] }],
  services: [pick("mandap"), pick("unpriced")],
  allocations: [{ categoryId: "look", paise: rs(20000) }, { categoryId: "food", paise: rs(60000) }],
});

describe("dividing a budget", () => {
  it("puts every amount of the engine under its service, and never makes one up", () => {
    const { rows, plannedPaise, otherPaise } = divide(plan, lines(plan), categories, services);
    expect(rows).toEqual([
      { categoryId: "food", plannedPaise: rs(60000), estimatedPaise: rs(51000), chosen: true },
      { categoryId: "look", plannedPaise: rs(20000), estimatedPaise: rs(25000), chosen: true },
      { categoryId: "light", plannedPaise: null, estimatedPaise: null, chosen: true },
      { categoryId: "own", plannedPaise: null, estimatedPaise: null, chosen: false },
    ]);
    expect(plannedPaise).toBe(rs(80000));
    expect(otherPaise).toBe(0);
  });

  it("all parts together are the engine's total", () => {
    const draft = { ...plan, services: [pick("mandap"), pick("gifts")], zoneId: "A" };
    const result = priceDraft(testConfig(), draft, "2026-12-26" as LocalDate);
    const { rows, otherPaise } = divide(draft, result.lines, categories, services);
    expect(rows.reduce((all, r) => all + (r.estimatedPaise ?? 0), 0) + otherPaise!).toBe(result.totalPaise);
  });

  it("changes one amount, clears it, and forgets services no longer wanted", () => {
    expect(allocate(plan, "look", rs(1))).toEqual([{ categoryId: "food", paise: rs(60000) }, { categoryId: "look", paise: rs(1) }]);
    expect(allocate({ ...plan, categoryIds: ["food"] }, "food", null)).toEqual([]);
  });
});