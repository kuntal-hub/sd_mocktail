import { typedNumber } from "@/core/digits";
import { BUDGET_RANGES, type BudgetRange } from "@/modules/gallery/constants";
import { PACKAGE_CATEGORIES, type PackageCategory } from "./constants";
import type { PublicPackage } from "./queries";

/* The filters of the package page (PUB-06). They live in the address, so a list can be shared. */

export interface PackageFilter {
  /** An event type's slug, "" for any */
  event: string;
  category: PackageCategory | "";
  /** 0 = not given */
  guests: number;
  budget: PackageBudget | "";
}
export type PackageBudget = BudgetRange | "on-request";
export const PACKAGE_BUDGETS: readonly PackageBudget[] = [...BUDGET_RANGES, "on-request"];

const LAKH = 1_00_000_00; // in paise

/** Only a complete price has a place in a range: part of one would look cheaper than it is. */
export function budgetOf({ status, totalPaise }: PublicPackage["price"]): PackageBudget {
  if (status !== "PRICED" || totalPaise === null) return "on-request";
  if (totalPaise < LAKH) return "under-1l";
  if (totalPaise <= 3 * LAKH) return "1-3l";
  if (totalPaise <= 5 * LAKH) return "3-5l";
  return totalPaise <= 10 * LAKH ? "5-10l" : "over-10l";
}

/** Can it be booked for this many people? With a fixed number, a smaller party still fits. */
export function suitsGuests(pkg: Pick<PublicPackage, "guests" | "minGuests" | "maxGuests" | "changeable">, guests: number): boolean {
  if (!pkg.changeable.includes("guests")) return guests <= pkg.guests;
  return guests >= (pkg.minGuests ?? 1) && guests <= (pkg.maxGuests ?? Number.MAX_SAFE_INTEGER);
}

export const matches = (pkg: PublicPackage, f: PackageFilter): boolean =>
  (!f.event || pkg.eventTypes.length === 0 || pkg.eventTypes.some((e) => e.slug === f.event)) &&
  (!f.category || pkg.category === f.category) &&
  (!f.guests || suitsGuests(pkg, f.guests)) &&
  (!f.budget || budgetOf(pkg.price) === f.budget);

/** From the address. Anything unknown counts as "any". */
export function readFilter(query: Record<string, string | string[] | undefined>): PackageFilter {
  const one = (key: string) => {
    const value = query[key];
    return typeof value === "string" ? value.slice(0, 80) : "";
  };
  return {
    event: one("event"),
    category: PACKAGE_CATEGORIES.find((c) => c === one("category")) ?? "",
    guests: Number(typedNumber(one("guests"))),
    budget: PACKAGE_BUDGETS.find((b) => b === one("budget")) ?? "",
  };
}
