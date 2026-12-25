import "server-only";
import { type Paise, sum } from "../money";
import { price } from "./engine";
import type { PriceLine, PricingConfig, PricingSelection } from "./types";

/**
 * A configuration whose amounts are the owner's internal costs instead of prices (SRV-05). It has the
 * same shape so the same rules count plates, staff and hours, but it must never leave the server: the
 * import above makes a browser bundle that contains this file fail to build.
 */
export type CostConfig = PricingConfig;

export interface CostResult {
  lines: PriceLine[];
  /** Sum of the costs the owner has entered. */
  knownPaise: Paise;
  /** false while any cost is missing: the real cost is then higher than `knownPaise`. */
  complete: boolean;
}

/** What this selection costs the business. Offers, tax and rounding are not costs. */
export function costOf(costs: CostConfig, selection: PricingSelection): CostResult {
  const plain = { ...costs, discounts: [], tax: { ...costs.tax, enabled: false } };
  const lines = price(plain, selection).lines.filter((l) => l.kind !== "rounding");
  return {
    lines,
    knownPaise: sum(lines.flatMap((l) => l.amountPaise ?? [])),
    complete: lines.length > 0 && lines.every((l) => l.amountPaise !== null),
  };
}
