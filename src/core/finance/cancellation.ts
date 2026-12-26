import { daysBetween, type LocalDate } from "../dates";
import { type Bp, type Paise, percentOf } from "../money";

export interface CancellationTier {
  /** the rule holds when the event is at least this many days away */
  daysBefore: number;
  percentBp: Bp;
}

/**
 * What the owner's own cancellation rules would charge (D-038). Only a proposal for the form: null
 * when there are no rules, no date or no agreed price, and the owner always decides the amount.
 */
export function suggestedCharge(
  tiers: readonly CancellationTier[],
  { agreedPaise, eventDate, today }: { agreedPaise: Paise | null; eventDate: LocalDate | null; today: LocalDate },
): { paise: Paise; percentBp: Bp; days: number } | null {
  if (agreedPaise === null || !eventDate || tiers.length === 0) return null;
  const days = Math.max(0, daysBetween(today, eventDate));
  const tier = [...tiers].sort((a, b) => b.daysBefore - a.daysBefore).find((t) => days >= t.daysBefore);
  return tier ? { paise: percentOf(agreedPaise, tier.percentBp), percentBp: tier.percentBp, days } : null;
}
