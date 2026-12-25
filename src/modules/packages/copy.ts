import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { draftSections } from "@/modules/menus/draft-server";
import { Discount } from "@/modules/pricing/model";
import { engineDiscount } from "@/modules/pricing/queries";
import type { PackageBase, PackageCopy } from "./base";
import { PACKAGE_PARTS } from "./constants";
import type { BaseSet, PartRules, PricedParts } from "./model";

/* From stored documents to what the pure rules and the engine take. Fields are listed by hand (SEC-03). */

export const baseOf = (set: BaseSet): PackageBase => ({
  cateringType: set.cateringType,
  guests: set.guestCount,
  sections: draftSections(set.menu.sections),
  components: set.components.map((c) => ({ key: c.key, qty: c.qty ?? null })),
  services: set.services.map((s) => ({
    serviceId: s.serviceId.toHexString(),
    ruleId: s.ruleId?.toHexString() ?? "",
    qty: s.qty ?? null,
    required: s.required,
  })),
});

export const rulesOf = (rules: PartRules): PartRules =>
  Object.fromEntries(PACKAGE_PARTS.map((part) => [part, rules[part]])) as PartRules;

/** Offers are looked up now: one that was stopped or has changed counts as it is today. */
export async function copyOf(ctx: BusinessContext, id: string, parts: PricedParts): Promise<PackageCopy> {
  const offers =
    parts.discountIds.length === 0 ? [] : await scoped(Discount, ctx).find({ _id: { $in: parts.discountIds }, active: true });
  return {
    id,
    basePricePaise: parts.basePricePaise,
    perPlateOffsetPaise: parts.perPlateOffsetPaise,
    minGuests: parts.guestCapacity.min,
    maxGuests: parts.guestCapacity.max,
    base: baseOf(parts.baseSet),
    rules: rulesOf(parts.customisation),
    discounts: offers.map(engineDiscount),
  };
}

/** Only the parts a customer's copy keeps, for storing them in the event. */
export const pricedParts = (row: PricedParts): PricedParts => ({
  basePricePaise: row.basePricePaise,
  baseSet: row.baseSet,
  perPlateOffsetPaise: row.perPlateOffsetPaise,
  guestCapacity: { min: row.guestCapacity.min, max: row.guestCapacity.max },
  customisation: rulesOf(row.customisation),
  discountIds: row.discountIds,
});
