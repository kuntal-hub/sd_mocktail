import { addDays, type LocalDate } from "../dates";
import { BP_100_PERCENT, type Bp, type Paise, sum } from "../money";
import { inPeriod } from "./periods";

/**
 * Partnership accounts (§16.4). A ledger of its own: nothing here is revenue or an expense, nothing
 * here changes net profit, and there is no kind of entry for a vendor payment (PTR-05).
 */
export const PARTNER_ENTRY_TYPES = [
  "contribution",
  "withdrawal",
  "expense_paid_personally",
  "distribution",
  "settlement",
] as const;
export type PartnerEntryType = (typeof PARTNER_ENTRY_TYPES)[number];

export const PARTNER_ENTRY_LABELS: Readonly<Record<PartnerEntryType, string>> = {
  contribution: "Contribution",
  withdrawal: "Withdrawal",
  expense_paid_personally: "Expense paid personally",
  distribution: "Profit share",
  settlement: "Settlement",
};

/** "in" adds to what the business holds for the partner, "out" lowers it. */
export type LedgerDirection = "in" | "out";

/** The direction is fixed by the type; only a settlement can go either way. */
export const ENTRY_DIRECTION: Readonly<Record<Exclude<PartnerEntryType, "settlement">, LedgerDirection>> = {
  contribution: "in",
  withdrawal: "out",
  expense_paid_personally: "in",
  distribution: "in",
};

export interface PartnerEntry {
  type: PartnerEntryType;
  direction: LedgerDirection;
  amountPaise: Paise;
  date: LocalDate;
  status: "active" | "void";
}

export interface PartnerTotals {
  contributedPaise: Paise;
  withdrawnPaise: Paise;
  expensesPaidPaise: Paise;
  distributedPaise: Paise;
  /** Settlements paid to the partner less those the partner paid in. */
  settledPaise: Paise;
  /** Above zero: the business holds this for the partner. Below zero: the partner owes it. */
  balancePaise: Paise;
}

/** One partner's totals. Void entries never count. */
export function partnerTotals(entries: readonly PartnerEntry[]): PartnerTotals {
  const active = entries.filter((e) => e.status === "active");
  const of = (type: PartnerEntryType, direction: LedgerDirection) =>
    sum(active.filter((e) => e.type === type && e.direction === direction).map((e) => e.amountPaise));
  return {
    contributedPaise: of("contribution", "in"),
    withdrawnPaise: of("withdrawal", "out"),
    expensesPaidPaise: of("expense_paid_personally", "in"),
    distributedPaise: of("distribution", "in"),
    settledPaise: sum([of("settlement", "out"), -of("settlement", "in")]),
    balancePaise: sum(active.map((e) => (e.direction === "in" ? e.amountPaise : -e.amountPaise))),
  };
}

/** The entry that brings a balance to zero, or null when there is nothing to settle. */
export function settlementFor(balancePaise: Paise): { direction: LedgerDirection; amountPaise: Paise } | null {
  if (balancePaise === 0) return null;
  return { direction: balancePaise > 0 ? "out" : "in", amountPaise: Math.abs(balancePaise) };
}

export interface PartnerShare {
  partnerId: string;
  percentBp: Bp;
}

/** "33.33" or "33.33%" as basis points. Null for anything else, and for shares of 0 or above 100. */
export function parsePercent(text: string): Bp | null {
  const match = /^(\d{1,3})(?:\.(\d{1,2}))?\s*%?$/.exec(text.trim());
  if (!match) return null;
  const bp = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return bp > 0 && bp <= BP_100_PERCENT ? bp : null;
}

export function sharesTotal(shares: readonly { percentBp: Bp }[]): Bp {
  return shares.reduce((total, s) => total + s.percentBp, 0);
}

/** Shares that can be used: whole basis points above zero, each partner once, exactly 100% (PTR-03). */
export function areValidShares(shares: readonly PartnerShare[]): boolean {
  return (
    shares.length > 0 &&
    shares.every((s) => Number.isSafeInteger(s.percentBp) && s.percentBp > 0) &&
    new Set(shares.map((s) => s.partnerId)).size === shares.length &&
    sharesTotal(shares) === BP_100_PERCENT
  );
}

/**
 * Splits an amount by share, in whole paise that always add up to the amount. Everyone gets their
 * share rounded down; the paise left over go to the largest remainders, first in the list on a tie.
 */
export function allocate(
  amountPaise: Paise,
  shares: readonly PartnerShare[],
): (PartnerShare & { amountPaise: Paise })[] {
  if (!Number.isSafeInteger(amountPaise) || amountPaise < 0) throw new RangeError("the amount must be whole paise, not below zero");
  if (!areValidShares(shares)) throw new RangeError("shares must be above zero and total 100%");
  const whole = BigInt(BP_100_PERCENT);
  const parts = shares.map((share, index) => {
    const exact = BigInt(amountPaise) * BigInt(share.percentBp);
    return { share, index, floor: Number(exact / whole), rest: Number(exact % whole) };
  });
  const left = sum([amountPaise, ...parts.map((p) => -p.floor)]);
  const extra = new Set(
    [...parts]
      .sort((a, b) => b.rest - a.rest || a.index - b.index)
      .slice(0, left)
      .map((p) => p.index),
  );
  return parts.map(({ share, index, floor }) => ({
    partnerId: share.partnerId,
    percentBp: share.percentBp,
    amountPaise: extra.has(index) ? floor + 1 : floor,
  }));
}

/** The agreement in force on a date: the latest one that had started by then. */
export function agreementOn<A extends { effectiveFrom: LocalDate }>(agreements: readonly A[], date: LocalDate): A | null {
  return agreements.reduce<A | null>(
    (best, a) => (a.effectiveFrom <= date && (!best || a.effectiveFrom > best.effectiveFrom) ? a : best),
    null,
  );
}

/**
 * The one agreement that covers a whole period. When shares changed inside it, the period has to be
 * split there: no single set of shares would be right.
 */
export function agreementForPeriod<A extends { effectiveFrom: LocalDate }>(
  agreements: readonly A[],
  period: { from: LocalDate; to: LocalDate },
): { agreement: A } | { problem: "none" } | { problem: "changed"; on: LocalDate } {
  const later = { from: addDays(period.from, 1), to: period.to };
  const agreement = agreementOn(agreements, period.from);
  const changes = agreements.map((a) => a.effectiveFrom).filter((d) => d >= later.from && inPeriod(d, later));
  const first = changes.sort()[0];
  if (first !== undefined) return { problem: "changed", on: first };
  return agreement ? { agreement } : { problem: "none" };
}

/** Profit earned so far that has not been shared out. Below zero: more was shared than was earned. */
export function undistributedProfit(
  netProfitToDatePaise: Paise,
  distributions: readonly { amountPaise: Paise; status: "draft" | "confirmed" | "void" }[],
): Paise {
  const shared = distributions.filter((d) => d.status === "confirmed").map((d) => -d.amountPaise);
  return sum([netProfitToDatePaise, ...shared]);
}

/** PTR-04: sharing out more than this needs the owner's explicit confirmation. */
export function exceedsUndistributed(amountPaise: Paise, undistributedPaise: Paise): boolean {
  return amountPaise > undistributedPaise;
}
