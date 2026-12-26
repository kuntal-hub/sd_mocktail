import type { LocalDate } from "@/core/dates";
import type { Paise } from "@/core/money";
import type { PriceResult, PricingConfig } from "@/core/pricing";
import { priceDraft } from "@/modules/menus/draft";
import { draftFromBase, packageToPrice } from "@/modules/packages/base";
import type { OtherPackage } from "@/modules/packages/queries";

/** More would be the list of packages again. */
const SHOWN = 3;

export interface CheaperPackage {
  slug: string;
  name: OtherPackage["name"];
  savingPaise: Paise;
}

/**
 * Another package as a way to spend less (§14.2): each one as the owner made it, for the customer's own
 * guests and day, priced by the engine. Only complete prices are compared.
 */
export function cheaperPackages(
  config: PricingConfig,
  plan: { guests: number; eventDate: LocalDate | ""; result: PriceResult },
  others: readonly OtherPackage[],
  today: LocalDate,
): CheaperPackage[] {
  const { guests, eventDate, result } = plan;
  if (guests <= 0 || result.status !== "COMPLETE" || result.totalPaise === null || result.issues.length > 0) return [];
  const now = result.totalPaise;
  return others
    .flatMap(({ slug, name, copy }) => {
      const { minGuests: min, maxGuests: max, rules, base } = copy;
      if ((min !== null && guests < min) || (max !== null && guests > max) || (!rules.guests && guests !== base.guests)) return [];
      const price = priceDraft(config, { ...draftFromBase(base), guests, eventDate }, today, packageToPrice(copy));
      if (price.status !== "COMPLETE" || price.totalPaise === null || price.issues.length > 0 || price.totalPaise >= now) return [];
      return [{ slug, name, savingPaise: now - price.totalPaise }];
    })
    .sort((a, b) => b.savingPaise - a.savingPaise)
    .slice(0, SHOWN);
}