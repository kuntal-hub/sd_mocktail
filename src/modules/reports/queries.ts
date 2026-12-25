import { type BookingMoney, type Period, type PeriodFigures, periodFigures, type ProfitView } from "@/core/finance";
import type { BusinessContext } from "@/lib/db/scoped";
import { expenseMoney } from "@/modules/expenses/queries";

/**
 * The money of every booking whose event is in the period, for core/finance.
 * Bookings do not exist yet, so there are none. When they do, load here the accepted snapshot,
 * payments, assignments with vendor payments, and commissions of each one, and nothing else in the
 * accounts has to change. Until then no screen may show a profit (docs/wave/p8.md).
 */
async function bookingMoney(_ctx: BusinessContext, _period: Period): Promise<BookingMoney[]> {
  return [];
}

/** Profit figures for a period. Every report and the profit distribution read them from here. */
export async function netProfitFor(
  ctx: BusinessContext,
  period: Period,
  view: ProfitView = "actual",
): Promise<PeriodFigures> {
  const [bookings, expenses] = await Promise.all([bookingMoney(ctx, period), expenseMoney(ctx, period)]);
  return periodFigures(bookings, expenses, period, view);
}
