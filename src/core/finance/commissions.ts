import { BP_100_PERCENT, type Bp, type Paise, percentOf, sum } from "../money";
import type { BookingFigures } from "./booking";

/** What a percentage commission is a percentage of. Always stated, never assumed (FIN-03). */
export const COMMISSION_BASES = ["agreed_price_ex_tax", "vendor_cost"] as const;
export type CommissionBase = (typeof COMMISSION_BASES)[number];

export const COMMISSION_BASE_LABELS: Readonly<Record<CommissionBase, string>> = {
  agreed_price_ex_tax: "Agreed price without tax",
  vendor_cost: "Agreed vendor cost",
};

/** There is no default rate: whoever records a commission states the amount, or the rate and its base. */
export type CommissionTerms =
  | { basis: "fixed"; amountPaise: Paise }
  | { basis: "percent"; rateBp: Bp; base: CommissionBase };

type BaseFigures = Pick<BookingFigures, "agreedPaise" | "taxPaise" | "vendorCostPaise" | "vendorsWithoutCost">;

/** The amount the rate applies to; null while it is not known, for example before a vendor's cost is agreed. */
export function commissionBase(base: CommissionBase, figures: BaseFigures): Paise | null {
  if (base === "agreed_price_ex_tax") return sum([figures.agreedPaise, -figures.taxPaise]);
  return figures.vendorsWithoutCost > 0 ? null : figures.vendorCostPaise;
}

/** The commission in paise, or null when its base is not known yet. */
export function commissionAmount(terms: CommissionTerms, figures: BaseFigures): Paise | null {
  if (terms.basis === "fixed") {
    if (!Number.isSafeInteger(terms.amountPaise) || terms.amountPaise <= 0) {
      throw new RangeError("a commission must be more than zero");
    }
    return terms.amountPaise;
  }
  if (!Number.isSafeInteger(terms.rateBp) || terms.rateBp <= 0 || terms.rateBp > BP_100_PERCENT) {
    throw new RangeError("a commission rate must be above 0% and at most 100%");
  }
  const base = commissionBase(terms.base, figures);
  return base === null ? null : percentOf(base, terms.rateBp);
}
