import type { LocalDate, LocalTime } from "./dates";
import type { Paise } from "./money";

/** Food tastings (§14.9): who may do what next, and when an answer of the owner still needs the customer's yes. */
export const TASTING_STATUSES = ["requested", "proposed", "approved", "declined", "completed", "cancelled"] as const;
export type TastingStatus = (typeof TASTING_STATUSES)[number];

type Person = "owner" | "customer";
const MOVES: Record<TastingStatus, Partial<Record<TastingStatus, Person | "both">>> = {
  requested: { approved: "owner", proposed: "owner", declined: "owner", cancelled: "customer" },
  // The customer takes the time we propose, or asks for another one; the owner may still say yes to their first wish.
  proposed: { approved: "both", requested: "customer", proposed: "owner", declined: "owner", cancelled: "customer" },
  approved: { approved: "owner", proposed: "owner", completed: "owner", declined: "owner", cancelled: "customer" },
  declined: {},
  completed: {},
  cancelled: {},
};

export const mayMoveTasting = (from: TastingStatus, to: TastingStatus, by: Person): boolean => MOVES[from][to] === by || MOVES[from][to] === "both";

export interface TastingTerms {
  date: LocalDate;
  time: LocalTime;
  /** null: the customer was not told a charge */
  chargePaise: Paise | null;
}

/**
 * The owner's answer is a yes only when the customer already agreed to all of it: their own day and
 * time, and no more money than they were told. Anything else is a proposal they have to accept.
 */
export function answerToTasting(agreed: TastingTerms, answer: TastingTerms & { chargePaise: Paise }): "approved" | "proposed" {
  const sameTime = agreed.date === answer.date && agreed.time === answer.time;
  return sameTime && answer.chargePaise <= (agreed.chargePaise ?? 0) ? "approved" : "proposed";
}

export const MAX_TASTING_PEOPLE = 20;
export const MAX_TASTING_DISHES = 12;
/** So many tastings of one customer can be open at a time. */
export const MAX_OPEN_TASTINGS = 3;