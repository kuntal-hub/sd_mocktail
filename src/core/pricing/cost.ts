import "server-only";
import { type Paise, sum } from "../money";
import { price } from "./engine";
import { isDerivedLine } from "./quotation";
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

export interface LineCost {
  /** the quotation line it belongs to, or a cost the customer sees no line for */
  id: string;
  /** null = the owner has not entered this cost */
  paise: Paise | null;
  source: "catalogue" | "owner";
}

/**
 * The cost behind each line of a quotation (QT-04). The owner's own figure wins over the catalogue's;
 * a cost the owner has not entered stays missing and makes the margin "at most", never exact.
 */
export function quotationCosts(
  costs: CostConfig,
  selection: PricingSelection,
  lines: readonly PriceLine[],
  own: Readonly<Record<string, Paise>> = {},
): { lines: LineCost[]; knownPaise: Paise; complete: boolean } {
  const fromCatalogue = new Map(costOf(costs, selection).lines.map((l) => [l.id, l.amountPaise]));
  const charged = lines.filter((l) => !isDerivedLine(l));
  const result = charged.map((l): LineCost => {
    if (Object.hasOwn(own, l.id)) return { id: l.id, paise: own[l.id]!, source: "owner" };
    // The catalogue keeps one cost for a service, together with its additional charge.
    const paise = l.kind === "service_extra" ? 0 : (fromCatalogue.get(l.id) ?? null);
    return { id: l.id, paise, source: "catalogue" };
  });
  return {
    lines: result,
    knownPaise: sum(result.map((c) => c.paise ?? 0)),
    complete: result.length > 0 && result.every((c) => c.paise !== null),
  };
}