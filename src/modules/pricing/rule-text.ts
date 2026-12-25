import { formatINR, type Paise } from "@/core/money";
import { type RuleType, slabLabel } from "@/core/pricing";

/** What each kind of price is called on the owner's screens, and when to use it. */
export const RULE_NAMES: Record<RuleType, { name: string; help: string }> = {
  ON_REQUEST: { name: "Price on Request", help: "No amount is shown. Customers ask, and you give the price in the quotation." },
  FIXED: { name: "One price for the event", help: "The same amount, whatever the number of guests." },
  PER_PERSON: { name: "Per person", help: "The price × the number of guests, or the number of people the customer enters." },
  PER_PLATE: { name: "Per plate", help: "The price × the number of guests." },
  PER_UNIT: { name: "Per piece", help: "The price × the number of pieces the customer chooses." },
  PER_HOUR: { name: "Per hour", help: "The price × the number of hours." },
  PER_DAY: { name: "Per day", help: "The price × the number of days." },
  PER_TRIP: { name: "Per trip", help: "The price × the number of trips." },
  PER_N_GUESTS: { name: "One for every group of guests", help: "For example one person for every 25 guests. A part of a group counts as a whole one." },
  QUANTITY_TIERS: { name: "Price each, by quantity", help: "The more pieces, the lower the price of each. For example 1–50: ₹20 each, 51 and more: ₹18 each." },
  GUEST_TIERS: { name: "One price, by number of guests", help: "One amount for the event that depends on the size. For example up to 200 guests: ₹10,000." },
  CUSTOM: { name: "Agreed for each event", help: "The amount is shown as “From”. The final price is on request." },
};

const PER: Partial<Record<RuleType, string>> = {
  PER_PERSON: "per person",
  PER_PLATE: "per plate",
  PER_UNIT: "each",
  PER_HOUR: "per hour",
  PER_DAY: "per day",
  PER_TRIP: "per trip",
};

/** One line that says what a price is, for lists: "₹800 for every 25 guests". */
export function ruleText(rule: {
  type: RuleType;
  sellingPaise: Paise | null;
  perNGuests?: number | null;
  tiers?: readonly { min: number; max: number | null; sellingPaise: Paise | null }[];
}): string {
  const { type, sellingPaise, perNGuests, tiers = [] } = rule;
  if (type === "QUANTITY_TIERS" || type === "GUEST_TIERS") {
    const parts = tiers.map((t) => `${slabLabel(t)}: ${t.sellingPaise === null ? "on request" : formatINR(t.sellingPaise)}`);
    return `${parts.join(", ")} (${type === "GUEST_TIERS" ? "by guests" : "each"})`;
  }
  if (type === "ON_REQUEST" || sellingPaise === null) return "Price on Request";
  const amount = formatINR(sellingPaise);
  if (type === "PER_N_GUESTS") return `${amount} for every ${perNGuests} guests`;
  if (type === "CUSTOM") return `From ${amount}`;
  return PER[type] ? `${amount} ${PER[type]}` : amount;
}
