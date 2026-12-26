import type { LocalDate } from "@/core/dates";
import { type BudgetAnswer, compareBudget } from "@/core/event-budget";
import type { Paise } from "@/core/money";
import { CATERING_TYPES, type CateringType, type PriceResult, type PricingConfig } from "@/core/pricing";
import { draftCounts, hasFood, type PlanDraft, priceDraft } from "@/modules/menus/draft";
import { type DishPlaces, removeSlot, replaceDish } from "@/modules/menus/edit";

/**
 * Ways to spend less (§14.2): fixed rules, each tried on a copy of the plan and priced by the engine. A
 * saving is always the difference between two results of the engine, and nothing is changed until the
 * customer takes it. Pure and safe for browsers.
 */
export type Change =
  | { kind: "variant"; serviceId: string; ruleId: string }
  | { kind: "dish"; slotKey: string; from: string; to: string }
  | { kind: "fewerDishes"; dishIds: string[] }
  | { kind: "service"; serviceId: string }
  | { kind: "cateringType"; type: CateringType };

export interface Suggestion {
  change: Change;
  part: Partial<PlanDraft>;
  /** the engine's price before minus its price after */
  savingPaise: Paise;
  result: PriceResult;
}
export interface Combination {
  changes: Change[];
  part: Partial<PlanDraft>;
  savingPaise: Paise;
  result: PriceResult;
  /** "within" is only possible when everything has a price */
  answer: BudgetAnswer;
}
export interface OptimizerInput {
  config: PricingConfig;
  draft: PlanDraft;
  today: LocalDate;
  places: DishPlaces;
  alternativesOf: (dishId: string) => readonly string[];
  /** whether something is wanted for which nothing has been chosen yet */
  undecided: (draft: PlanDraft) => boolean;
  /** the plan without this service, and without its category when nothing else of it is left */
  without: (draft: PlanDraft, serviceId: string) => Partial<PlanDraft>;
}

/** More dishes than this would be another menu, not a saving. */
const MOST_DISHES = 3;
/** The least noticeable change first: a combination stops as soon as the budget is met. */
const ORDER: readonly Change["kind"][] = ["variant", "dish", "service", "fewerDishes", "cateringType"];

const unpriced = (r: PriceResult) => r.lines.filter((l) => l.amountPaise === null).map((l) => l.id).sort().join("|");

/** What a change saves, or null when nobody can say: another open price would make the difference meaningless. */
function saving(before: PriceResult, after: PriceResult): Paise | null {
  if (before.totalPaise === null || after.totalPaise === null || before.status === "ON_REQUEST" || after.status === "ON_REQUEST") return null;
  if (before.issues.length > 0 || after.issues.length > 0 || unpriced(before) !== unpriced(after)) return null;
  const less = before.totalPaise - after.totalPaise;
  return less > 0 ? less : null;
}

/** Every single change that costs less, the biggest saving first. */
export function suggestSavings(input: OptimizerInput): Suggestion[] {
  const { config, draft, today } = input;
  const before = priceDraft(config, draft, today);
  return candidates(input)
    .flatMap(({ change, part }) => {
      const result = priceDraft(config, { ...draft, ...part }, today);
      const savingPaise = saving(before, result);
      return savingPaise === null ? [] : [{ change, part, savingPaise, result }];
    })
    .sort((a, b) => b.savingPaise - a.savingPaise);
}

/** Several changes together, as few as it takes to meet the budget. Null without a budget, or when nothing helps. */
export function suggestCombination(input: OptimizerInput): Combination | null {
  const { config, today, undecided } = input;
  const before = priceDraft(config, input.draft, today);
  const judge = (plan: PlanDraft, result: PriceResult) => compareBudget(plan.budget, plan.guests, result, undecided(plan));
  if (judge(input.draft, before).state !== "over") return null;
  let draft = input.draft;
  let result = before;
  const changes: Change[] = [];
  for (const kind of ORDER) {
    for (;;) {
      if (judge(draft, result).state !== "over") break;
      const best = suggestSavings({ ...input, draft }).find((s) => s.change.kind === kind);
      if (!best) break;
      draft = { ...draft, ...best.part };
      result = best.result;
      changes.push(best.change);
      if (kind === "cateringType" || kind === "fewerDishes") break; // once is enough for these two
    }
  }
  if (changes.length < 2) return null; // a single change is in the list already
  const { services, sections, components, cateringType, optionalIds, categoryIds } = draft;
  return {
    changes,
    part: { services, sections, components, cateringType, optionalIds, categoryIds },
    savingPaise: before.totalPaise! - result.totalPaise!,
    result,
    answer: judge(draft, result),
  };
}

function candidates({ config, draft, today, places, alternativesOf, without }: OptimizerInput): Pick<Suggestion, "change" | "part">[] {
  const found: Pick<Suggestion, "change" | "part">[] = [];

  for (const mine of draft.services) {
    const rules = config.services[mine.serviceId]?.rules ?? [];
    const now = rules.find((r) => (mine.ruleId ? r.id === mine.ruleId : r.isDefault)) ?? rules[0];
    for (const rule of rules) {
      // Only the same kind of price: "for each hour" beside "for the event" would not be the same thing.
      if (!now || rule.id === now.id || rule.type !== now.type) continue;
      const ruleId = rule.isDefault ? "" : rule.id;
      found.push({
        change: { kind: "variant", serviceId: mine.serviceId, ruleId: rule.id },
        part: { services: draft.services.map((s) => (s === mine ? { ...s, ruleId } : s)) },
      });
    }
    // Nothing the customer wants is ever proposed to be left out (BME-08): only what they marked.
    if (draft.optionalIds.includes(mine.serviceId)) {
      found.push({
        change: { kind: "service", serviceId: mine.serviceId },
        part: without(draft, mine.serviceId),
      });
    }
  }
  if (!hasFood(draft)) return found;

  const slots = draft.sections.flatMap((s) => s.slots);
  const served = new Set(slots.flatMap((s) => s.options.filter((o) => o.isDefault).map((o) => o.menuItemId)));
  for (const slot of slots) {
    for (const { menuItemId: from, isDefault } of slot.options) {
      if (!isDefault || !config.dishes[from]?.premium) continue;
      for (const to of alternativesOf(from)) {
        if (!config.dishes[to] || config.dishes[to].premium || served.has(to)) continue;
        found.push({ change: { kind: "dish", slotKey: slot.key, from, to }, part: { sections: replaceDish(draft.sections, slot.key, from, to, places) } });
      }
    }
  }

  const fewer = toLowerSlab(config, draft, today);
  if (fewer) found.push(fewer);

  for (const type of CATERING_TYPES) {
    // Serving alone is another job, not a cheaper meal.
    if (type === draft.cateringType || type === "SERVING_ONLY" || draft.cateringType === "SERVING_ONLY" || !config.catering.types[type].enabled) continue;
    const components = draft.components.filter((c) => config.catering.types[type].components[c.key].mode === "optional");
    found.push({ change: { kind: "cateringType", type }, part: { cateringType: type, components } });
  }
  return found;
}

/** Takes out just enough dishes to reach the next lower range of the rate table, from the fullest sections. */
function toLowerSlab(config: PricingConfig, draft: PlanDraft, today: LocalDate): Pick<Suggestion, "change" | "part"> | null {
  const start = draftCounts(config, draft, today);
  if (!start?.itemSlab) return null;
  let sections = draft.sections;
  const dishIds: string[] = [];
  while (dishIds.length < MOST_DISHES) {
    const counts = draftCounts(config, { ...draft, sections }, today);
    if (!counts?.itemSlab) return null;
    if (counts.itemSlab.min < start.itemSlab.min) return { change: { kind: "fewerDishes", dishIds }, part: { sections } };
    const fullest = [...sections].filter((s) => s.slots.length > 1).sort((a, b) => b.slots.length - a.slots.length)[0];
    // Only places with one ordinary dish: a choice between dishes was made on purpose.
    const slot = fullest?.slots.findLast((s) => s.options.length === 1 && config.dishes[s.options[0]!.menuItemId]?.countsTowardSlab);
    if (!slot) return null;
    dishIds.push(slot.options[0]!.menuItemId);
    sections = removeSlot(sections, slot.key);
  }
  const counts = draftCounts(config, { ...draft, sections }, today);
  return counts?.itemSlab && counts.itemSlab.min < start.itemSlab.min ? { change: { kind: "fewerDishes", dishIds }, part: { sections } } : null;
}
