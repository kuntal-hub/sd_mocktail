import { addDays, localToUtc } from "@/core/dates";
import { type BookingMoney, isCancelled, type Period, type PeriodFigures, periodFigures, type ProfitView } from "@/core/finance";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { Booking, type BookingDoc } from "@/modules/bookings/model";
import { loadBookingsMoney } from "@/modules/bookings/money";
import { expenseMoney } from "@/modules/expenses/queries";

export interface MoneyOfBooking {
  booking: BookingDoc;
  money: BookingMoney;
}

/**
 * A price is accepted, or the charge of the cancellation is decided: only then does a booking have
 * figures. A request that was closed before any price or money is not a booking for the accounts.
 */
function hasFigures(m: BookingMoney): boolean {
  if (!isCancelled(m.status)) return m.price !== null;
  const touched = m.price !== null || m.payments.length > 0 || m.commissions.length > 0 || m.expensesPaise > 0 || m.vendors.some((v) => v.payments.length > 0 || v.settledCostPaise);
  return m.cancellationChargePaise !== null && touched;
}

/**
 * Every booking with figures whose event is in the period, with all its money. A booking without a
 * day counts where it was agreed, exactly as loadBookingsMoney() dates it. All reports start here.
 */
export async function bookingsIn(ctx: BusinessContext, period: Period): Promise<MoneyOfBooking[]> {
  await connectDb();
  const { from, to } = period;
  const day = { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) };
  const made = { ...(from ? { $gte: localToUtc(from) } : {}), ...(to ? { $lt: localToUtc(addDays(to, 1)) } : {}) };
  const priced = { $or: [{ agreedPricePaise: { $ne: null } }, { "cancellation.chargePaise": { $ne: null } }] };
  const dated = from || to ? { $or: [{ eventDate: day }, { eventDate: null, createdAt: made }] } : {};
  const rows = (await scoped(Booking, ctx).find({ $and: [priced, dated] }).sort({ eventDate: 1, _id: 1 })) as BookingDoc[];
  const money = await loadBookingsMoney(ctx, rows);
  return rows.map((booking) => ({ booking, money: money.get(booking._id.toHexString())! })).filter((r) => hasFigures(r.money));
}

/** Profit figures for a period. Every report and the profit distribution read them from here. */
export async function netProfitFor(ctx: BusinessContext, period: Period, view: ProfitView = "actual"): Promise<PeriodFigures> {
  const [bookings, expenses] = await Promise.all([bookingsIn(ctx, period), expenseMoney(ctx, period)]);
  return periodFigures(bookings.map((b) => b.money), expenses, period, view);
}
