import { addDays, type LocalDate } from "../dates";
import { type Paise, sum } from "../money";

/**
 * Splits an amount in the ratio of the weights, in whole paise that add up to the amount exactly.
 * Null when there is nothing to split by.
 */
export function splitByWeight(amountPaise: Paise, weights: readonly Paise[]): Paise[] | null {
  if (weights.some((w) => !Number.isSafeInteger(w) || w < 0)) throw new RangeError("weights must be whole and not below zero");
  const whole = weights.reduce((n, w) => n + BigInt(w), 0n);
  if (whole === 0n) return null;
  const sign = amountPaise < 0 ? -1 : 1;
  const amount = BigInt(Math.abs(amountPaise));
  const parts = weights.map((w, index) => ({ index, paise: (amount * BigInt(w)) / whole, rest: (amount * BigInt(w)) % whole }));
  let left = Number(amount - parts.reduce((n, p) => n + p.paise, 0n));
  // The paise lost by rounding down go to the largest remainders, the first one on a tie.
  for (const p of [...parts].sort((a, b) => (a.rest === b.rest ? a.index - b.index : a.rest > b.rest ? -1 : 1))) {
    if (left === 0) break;
    p.paise += 1n;
    left -= 1;
  }
  return parts.map((p) => Number(p.paise) * sign || 0);
}

export interface ServiceRevenue {
  key: string;
  bookings: number;
  revenuePaise: Paise;
}

/**
 * Service-wise revenue (FIN-02). The revenue of each booking, after discount, reductions and tax, is
 * divided in the ratio of the lines the customer accepted, so the services add up to the revenue of
 * the period. `fallback` names what has no lines, such as a cancellation charge.
 */
export function revenueByService(
  bookings: readonly { revenuePaise: Paise; lines: readonly { key: string; amountPaise: Paise }[]; fallback: string }[],
): ServiceRevenue[] {
  const rows = new Map<string, ServiceRevenue>();
  for (const { revenuePaise, lines, fallback } of bookings) {
    const parts = splitByWeight(revenuePaise, lines.map((l) => l.amountPaise));
    const shares = new Map<string, Paise>();
    if (parts) lines.forEach((l, i) => shares.set(l.key, sum([shares.get(l.key) ?? 0, parts[i]!])));
    else shares.set(fallback, revenuePaise);
    for (const [key, paise] of shares) {
      const row = rows.get(key) ?? { key, bookings: 0, revenuePaise: 0 };
      rows.set(key, { key, bookings: row.bookings + 1, revenuePaise: sum([row.revenuePaise, paise]) });
    }
  }
  return [...rows.values()].sort((a, b) => b.revenuePaise - a.revenuePaise || (a.key < b.key ? -1 : 1));
}

/** Every month from the first to the last, also the empty ones, as first days. */
export function monthsBetween(from: LocalDate, to: LocalDate): LocalDate[] {
  const months: LocalDate[] = [];
  for (let month = `${from.slice(0, 7)}-01`; month <= to; month = `${addDays(month, 31).slice(0, 7)}-01`) months.push(month);
  return months;
}

/** The last day to pay the rest of the price: so many days before the event. Null while the event has no day. */
export function balanceDueOn(eventDate: LocalDate | null, daysBefore: number): LocalDate | null {
  return eventDate === null ? null : addDays(eventDate, -daysBefore);
}
