import { addDays, isLocalDate, type LocalDate } from "../dates";
import { type Paise, sum } from "../money";
import type { BookingStatus } from "../workflow/booking";
import { type BookingFigures, type BookingMoney, bookingFigures, isCancelled, netProfit, vendorCost, vendorPaid } from "./booking";
import type { ExpenseMoney } from "./expenses";

/** Both days are included. A missing day leaves that side open. */
export interface Period {
  from: LocalDate | null;
  to: LocalDate | null;
}

export function inPeriod(date: LocalDate, period: Period): boolean {
  return (period.from === null || date >= period.from) && (period.to === null || date <= period.to);
}

/** The calendar month a date is in. */
export function monthOf(date: LocalDate): { from: LocalDate; to: LocalDate } {
  const from = `${date.slice(0, 7)}-01`;
  const next = addDays(from, 31).slice(0, 7);
  return { from, to: addDays(`${next}-01`, -1) };
}

/** The periods an owner list offers as one tap; "all" has no first or last day. */
export const PERIOD_PRESETS = ["month", "last_month", "year", "all"] as const;
export type PeriodPreset = (typeof PERIOD_PRESETS)[number];

export function presetPeriod(preset: PeriodPreset, today: LocalDate): Period {
  const month = monthOf(today);
  if (preset === "month") return month;
  if (preset === "last_month") return monthOf(addDays(month.from, -1));
  if (preset === "year") return { from: `${today.slice(0, 4)}-01-01`, to: `${today.slice(0, 4)}-12-31` };
  return { from: null, to: null };
}

/** The period an address asks for: chosen days first, then a preset, else this month. */
export function choosePeriod(
  asked: { period?: unknown; from?: unknown; to?: unknown },
  today: LocalDate,
): { preset: PeriodPreset | null; period: Period } {
  const from = isLocalDate(asked.from) ? asked.from : null;
  const to = isLocalDate(asked.to) ? asked.to : null;
  if ((from || to) && !(from && to && from > to)) return { preset: null, period: { from, to } };
  const preset = PERIOD_PRESETS.find((p) => p === asked.period) ?? "month";
  return { preset, period: presetPeriod(preset, today) };
}
/**
 * "actual": bookings that are finished. "projection": also confirmed ones still to come, and must be
 * labelled as a projection wherever it is shown (§16.2).
 */
export type ProfitView = "actual" | "projection";

const UPCOMING: ReadonlySet<BookingStatus> = new Set(["CONFIRMED", "VENDOR_ASSIGNED", "PREPARATION", "IN_PROGRESS"]);

/**
 * Whether a booking counts in a profit report. It belongs to the period of its event date, once
 * completed. A cancelled booking belongs there too, with the charge that was kept.
 */
export function countsInPeriod(
  booking: Pick<BookingMoney, "status" | "eventDate">,
  period: Period,
  view: ProfitView = "actual",
): boolean {
  if (!inPeriod(booking.eventDate, period)) return false;
  if (booking.status === "COMPLETED" || isCancelled(booking.status)) return true;
  return view === "projection" && UPCOMING.has(booking.status);
}

export type PeriodFigures = Omit<BookingFigures, "customerOutstandingPaise" | "vendorOutstandingPaise"> & {
  /** Finished and cancelled bookings in the period, plus upcoming ones in the projection. */
  bookings: number;
  /** Money customers still owe on these bookings; never lowered by what is owed to other customers. */
  customerDuePaise: Paise;
  owedToCustomersPaise: Paise;
  vendorDuePaise: Paise;
};

/**
 * Profit for a period: the bookings whose event falls in it, minus the expenses dated in it. An
 * expense counts on its own date even when its booking is in another month, so pass all expenses.
 */
export function periodFigures(
  bookings: readonly BookingMoney[],
  expenses: readonly ExpenseMoney[],
  period: Period,
  view: ProfitView = "actual",
): PeriodFigures {
  const counted = bookings.filter((b) => countsInPeriod(b, period, view));
  const figures = counted.map(bookingFigures);
  const total = (of: (f: BookingFigures) => number) => sum(figures.map(of));
  const totals = {
    grossPaise: total((f) => f.grossPaise),
    discountPaise: total((f) => f.discountPaise),
    agreedPaise: total((f) => f.agreedPaise),
    taxPaise: total((f) => f.taxPaise),
    priceReductionPaise: total((f) => f.priceReductionPaise),
    receivedPaise: total((f) => f.receivedPaise),
    refundedPaise: total((f) => f.refundedPaise),
    vendorCostPaise: total((f) => f.vendorCostPaise),
    vendorPaidPaise: total((f) => f.vendorPaidPaise),
    vendorsWithoutCost: total((f) => f.vendorsWithoutCost),
    revenuePaise: total((f) => f.revenuePaise),
    grossMarginPaise: total((f) => f.grossMarginPaise),
    commissionsPayablePaise: total((f) => f.commissionsPayablePaise),
    commissionsReceivablePaise: total((f) => f.commissionsReceivablePaise),
    expensesPaise: sum(
      expenses.filter((e) => e.status === "active" && inPeriod(e.date, period)).map((e) => e.amountPaise),
    ),
  };
  return {
    ...totals,
    bookings: figures.length,
    customerDuePaise: total((f) => Math.max(0, f.customerOutstandingPaise)),
    owedToCustomersPaise: total((f) => Math.max(0, -f.customerOutstandingPaise)),
    // Vendor by vendor, so money one of them has to give back never hides what another one still gets.
    vendorDuePaise: sum(counted.flatMap((b) => b.vendors.map((v) => Math.max(0, (vendorCost(v, isCancelled(b.status)) ?? 0) - vendorPaid(v))))),
    netProfitPaise: netProfit(totals),
  };
}

/** The same period as part of an address, so links, exports and printed pages show the same days. */
export function periodQuery({ preset, period }: { preset: PeriodPreset | null; period: Period }): Record<string, string> {
  return preset ? { period: preset } : { ...(period.from ? { from: period.from } : {}), ...(period.to ? { to: period.to } : {}) };
}
