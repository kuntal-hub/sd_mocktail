import "server-only";
import { type Paise, sum } from "../money";
import { type CostConfig, costOf } from "./cost";
import { price } from "./engine";
import { pricePackage } from "./packages";
import type { PackageForPricing, PriceResult, PricingConfig, PricingSelection } from "./types";

/** What the owner sees about a package's price (PKG-07). Holds costs, so it never leaves the owner panel. */
export interface PackageCheck {
  /** What a customer pays for the package unchanged, today. */
  customer: PriceResult;
  /** The same dishes and services at the owner's normal rates, without offers and tax. */
  separately: PriceResult;
  costPaise: Paise;
  /** false while a cost is missing: the real cost is then higher. */
  costComplete: boolean;
  /** The business would earn less than its own (known) cost, after the package's offers and without tax. */
  belowCost: boolean;
}

export function checkPackage(prices: PricingConfig, costs: CostConfig, pkg: PackageForPricing, selection: PricingSelection): PackageCheck {
  const customer = pricePackage(prices, pkg, selection);
  const plain = { ...prices, discounts: [], tax: { ...prices.tax, enabled: false } };
  const cost = costOf(costs, selection);
  const tax = sum(customer.lines.flatMap((l) => (l.kind === "tax" ? (l.amountPaise ?? 0) : [])));
  const earned = customer.totalPaise === null ? null : customer.totalPaise - tax - (customer.includedTaxPaise ?? 0);
  return {
    customer,
    separately: price(plain, selection),
    costPaise: cost.knownPaise,
    costComplete: cost.complete,
    belowCost: earned !== null && pkg.basePricePaise !== null && earned < cost.knownPaise,
  };
}
