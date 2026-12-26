import { multiply, type Paise } from "./money";
import type { PriceResult } from "./pricing";

/**
 * A customer's own budget and how an estimate compares with it (BME-03). The amounts here are theirs,
 * never a price. Pure and safe for browsers.
 */
export const BUDGET_MODES = ["", "exact", "range", "per_person"] as const;
export type BudgetMode = (typeof BUDGET_MODES)[number];
/** ₹100 crore: more than any event, and far inside the safe range even for one person. */
export const MAX_BUDGET_PAISE: Paise = 100_000_000_000;

export interface EventBudget {
  /** "" = not said */
  mode: BudgetMode;
  /** only for a range */
  minPaise: Paise | null;
  /** the amount; for a range its upper end, for "per_person" the amount for one guest */
  maxPaise: Paise | null;
  /** a firm maximum: going over is a clear warning, but never stops a request */
  strict: boolean;
}

/** The most the whole event may cost; null while that is not known. */
export function budgetLimit({ mode, maxPaise }: EventBudget, guests: number): Paise | null {
  if (mode === "" || maxPaise === null || maxPaise <= 0) return null;
  if (mode !== "per_person") return maxPaise;
  return guests > 0 && maxPaise <= MAX_BUDGET_PAISE / guests ? multiply(maxPaise, guests) : null;
}

export type BudgetAnswer =
  | { state: "none" }
  /** `left` is what remains of the budget */
  | { state: "within"; limit: Paise; left: Paise }
  /** also when only a part has a price: that part alone is too much already */
  | { state: "over"; limit: Paise; over: Paise }
  /** something has no price yet, so nobody can say that it fits */
  | { state: "open"; limit: Paise; known: Paise };

/**
 * "Price on Request" never counts as fitting: only a complete price can be within a budget.
 * `undecided`: something is wanted for which nothing has been chosen yet.
 */
export function compareBudget(
  budget: EventBudget,
  guests: number,
  result: Pick<PriceResult, "status" | "totalPaise" | "issues">,
  undecided: boolean,
): BudgetAnswer {
  const limit = budgetLimit(budget, guests);
  if (limit === null) return { state: "none" };
  const known = result.status === "ON_REQUEST" ? 0 : (result.totalPaise ?? 0);
  if (known > limit) return { state: "over", limit, over: known - limit };
  if (result.status !== "PRICED" || result.issues.length > 0 || undecided) return { state: "open", limit, known };
  return { state: "within", limit, left: limit - known };
}
