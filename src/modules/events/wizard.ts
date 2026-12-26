import type { ServiceKey } from "@/core/service-types";
import type { AddOnKind } from "@/modules/catalog/constants";
import { hasFood, type PlanDraft } from "@/modules/menus/draft";

/**
 * The ten steps of "Build My Own Event" (§11) and which of them a plan needs. Pure and safe for
 * browsers; the server uses the same rules before it accepts a request.
 */
export const STEPS = ["details", "budget", "services", "catering", "decoration", "other", "extras", "summary", "preview", "send"] as const;
export type StepKey = (typeof STEPS)[number];
export const stepNumber = (key: StepKey) => STEPS.indexOf(key) + 1;
export const stepAt = (number: number): StepKey => STEPS[number - 1] ?? "details";

export interface PlanCategory {
  id: string;
  /** One of the twelve fixed categories; null for one the owner added */
  key: ServiceKey | null;
}
export interface PlanService {
  id: string;
  categoryId: string;
  addOnKind: AddOnKind | null;
}

type Part = "catering" | "decoration" | "other" | "extras";
const LOOK: readonly (ServiceKey | null)[] = ["decoration", "lighting", "flower-decoration"];
/** The step in which a category's services are chosen. Categories the owner added belong to "other services". */
export const partOf = ({ key }: Pick<PlanCategory, "key">): Part =>
  key === "catering" ? "catering" : LOOK.includes(key) ? "decoration" : key === "custom" ? "extras" : "other";

/** Steps for services nobody asked for are left out; add-ons can always be looked at. */
export function visibleSteps(draft: Pick<PlanDraft, "categoryIds">, categories: readonly PlanCategory[]): StepKey[] {
  const wanted = new Set(categories.filter((c) => draft.categoryIds.includes(c.id)).map(partOf));
  return STEPS.filter((s) => (s !== "catering" && s !== "decoration" && s !== "other") || wanted.has(s));
}

/** The services to choose from in one step, by category in the owner's order. */
export function servicesIn<S extends PlanService>(
  step: "decoration" | "other" | "extras",
  draft: Pick<PlanDraft, "categoryIds">,
  categories: readonly PlanCategory[],
  services: readonly S[],
): { categoryId: string; services: S[] }[] {
  const wanted = (c: PlanCategory) => draft.categoryIds.includes(c.id);
  const here = (c: PlanCategory) =>
    step === "extras" ? partOf(c) === "extras" || (partOf(c) === "catering" && wanted(c)) : partOf(c) === step && wanted(c);
  return categories
    .filter(here)
    .map((c) => ({ categoryId: c.id, services: services.filter((s) => s.categoryId === c.id) }))
    .filter((g) => step !== "extras" || g.services.length > 0);
}

/** Ticks a category on or off. Taking one off also takes its services, so nothing unseen stays in the price. */
export function toggleCategory(draft: PlanDraft, category: PlanCategory, services: readonly PlanService[]): Partial<PlanDraft> {
  const on = !draft.categoryIds.includes(category.id);
  const gone = new Set(on ? [] : services.filter((s) => s.categoryId === category.id).map((s) => s.id));
  return {
    categoryIds: on ? [...draft.categoryIds, category.id] : draft.categoryIds.filter((id) => id !== category.id),
    services: draft.services.filter((s) => !gone.has(s.serviceId)),
    optionalIds: draft.optionalIds.filter((id) => !gone.has(id)),
    ...(category.key === "catering" ? { catering: on ? ("open" as const) : ("none" as const) } : {}),
  };
}

/** The plan without one service. Its category goes too when nothing else of it is left; food stays wanted without a counter. */
export function withoutService(draft: PlanDraft, serviceId: string, categories: readonly PlanCategory[], services: readonly PlanService[]): Partial<PlanDraft> {
  const categoryOf = (id: string) => services.find((s) => s.id === id)?.categoryId;
  const left = draft.services.filter((s) => s.serviceId !== serviceId);
  const category = categories.find((c) => c.id === categoryOf(serviceId));
  const empty = category && category.key !== "catering" && !left.some((s) => categoryOf(s.serviceId) === category.id);
  return {
    services: left,
    optionalIds: draft.optionalIds.filter((id) => id !== serviceId),
    categoryIds: empty ? draft.categoryIds.filter((id) => id !== category.id) : draft.categoryIds,
  };
}

/** What is wanted but not chosen yet: it is in the request, and not in the estimate. */
export function undecided(draft: PlanDraft, categories: readonly PlanCategory[], services: readonly PlanService[]): string[] {
  const chosen = new Set(draft.services.map((s) => services.find((x) => x.id === s.serviceId)?.categoryId));
  return categories.filter((c) => draft.categoryIds.includes(c.id) && (c.key === "catering" ? !hasFood(draft) : !chosen.has(c.id))).map((c) => c.id);
}
