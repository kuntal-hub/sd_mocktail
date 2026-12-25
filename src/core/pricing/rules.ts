import type { LocalDate } from "../dates";
import { multiply, type Paise } from "../money";
import { findSlab } from "./slabs";
import { MAX_COUNT, type PriceIssue, type PriceRule, type PriceUnit } from "./types";

export interface Charge {
  /** null = Price on Request, or not chargeable because of `issue` */
  amountPaise: Paise | null;
  qty: number | null;
  unitPaise: Paise | null;
  minimumApplied: boolean;
  issue: Pick<PriceIssue, "code" | "limit"> | null;
}

export const isCount = (n: number): boolean => Number.isInteger(n) && n >= 1 && n <= MAX_COUNT;

/** What one rule charges (SRV-04 to SRV-06). `date` is the event date, or today while it is not known. */
export function chargeRule(rule: PriceRule, input: { guests: number; qty?: number; date: LocalDate }): Charge {
  const { guests, qty, date } = input;
  const none = (issue: Charge["issue"] = null, count: number | null = null): Charge => ({
    amountPaise: null,
    qty: count,
    unitPaise: null,
    minimumApplied: false,
    issue,
  });
  if (qty !== undefined && !isCount(qty)) return none({ code: "INVALID_QUANTITY", limit: null });
  if ((rule.validFrom && date < rule.validFrom) || (rule.validTo && date > rule.validTo)) {
    return none({ code: "NOT_ON_THIS_DATE", limit: null });
  }

  const charge = (count: number, unitPaise: Paise | null): Charge => {
    if (unitPaise === null) return none(null, count);
    const amount = multiply(unitPaise, count);
    const minimum = rule.minChargePaise ?? 0;
    return { amountPaise: Math.max(amount, minimum), qty: count, unitPaise, minimumApplied: amount < minimum, issue: null };
  };
  const limited = (count: number, unitPaise: Paise | null): Charge => {
    if (rule.minQty && count < rule.minQty) return none({ code: "BELOW_MINIMUM", limit: rule.minQty }, count);
    if (rule.maxQty && count > rule.maxQty) return none({ code: "ABOVE_MAXIMUM", limit: rule.maxQty }, count);
    return charge(count, unitPaise);
  };
  const tierPrice = (count: number) => findSlab(rule.tiers ?? [], count)?.sellingPaise ?? null;

  switch (rule.type) {
    case "FIXED":
      return charge(1, rule.sellingPaise);
    case "PER_PERSON":
    case "PER_PLATE":
      return limited(qty ?? guests, rule.sellingPaise);
    case "PER_UNIT":
    case "PER_HOUR":
    case "PER_DAY":
    case "PER_TRIP":
      return limited(qty ?? rule.minQty ?? 1, rule.sellingPaise);
    case "QUANTITY_TIERS": {
      const count = qty ?? rule.minQty ?? 1;
      return limited(count, tierPrice(count));
    }
    case "GUEST_TIERS":
      return charge(1, tierPrice(guests));
    case "PER_N_GUESTS":
      return rule.perNGuests ? charge(Math.ceil(guests / rule.perNGuests), rule.sellingPaise) : none();
    case "CUSTOM": // agreed for each event; a price entered here is only a starting price
    case "ON_REQUEST":
      return none();
  }
}

const UNITS: Record<PriceRule["type"], PriceUnit> = {
  FIXED: "FIXED",
  PER_PERSON: "PER_PERSON",
  PER_PLATE: "PER_PLATE",
  PER_UNIT: "PER_UNIT",
  PER_HOUR: "PER_HOUR",
  PER_DAY: "PER_DAY",
  PER_TRIP: "PER_TRIP",
  QUANTITY_TIERS: "PER_UNIT",
  GUEST_TIERS: "FIXED",
  PER_N_GUESTS: "PER_UNIT",
  CUSTOM: "FIXED",
  ON_REQUEST: "FIXED",
};

export interface FromPrice {
  paise: Paise;
  unit: PriceUnit;
}

/** The lowest price of one rule, for "From ₹…". null when it has none. */
export function ruleFromPrice(rule: PriceRule): FromPrice | null {
  if (rule.type === "ON_REQUEST") return null;
  const unit = UNITS[rule.type];
  const tiered = rule.type === "QUANTITY_TIERS" || rule.type === "GUEST_TIERS";
  const prices = tiered ? (rule.tiers ?? []).flatMap((t) => t.sellingPaise ?? []) : [rule.sellingPaise ?? []].flat();
  if (prices.length === 0) return null;
  const lowest = Math.min(...prices);
  // A one-off price is what is paid at least, so what always comes on top belongs in it.
  if (unit === "FIXED") return { paise: Math.max(lowest, rule.minChargePaise ?? 0) + (rule.additionalPaise ?? 0), unit };
  return { paise: lowest, unit };
}

/**
 * The "From" price of a service: the lowest among the prices that count the same thing as its default
 * price ("per hour" is never compared with "per day"). Prices whose dates are over are left out.
 */
export function fromPriceOf(rules: readonly (PriceRule & { isDefault: boolean })[], today: LocalDate): FromPrice | null {
  const known = rules
    .filter((r) => !r.validTo || r.validTo >= today)
    .flatMap((r) => {
      const from = ruleFromPrice(r);
      return from ? [{ ...from, isDefault: r.isDefault }] : [];
    });
  const main = known.find((k) => k.isDefault) ?? known[0];
  if (!main) return null;
  return { unit: main.unit, paise: Math.min(...known.filter((k) => k.unit === main.unit).map((k) => k.paise)) };
}
