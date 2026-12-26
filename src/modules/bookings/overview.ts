import type { Types } from "mongoose";
import { type LocalDate, toLocalDate } from "@/core/dates";
import { bookingFigures, feesTotal, isCancelled } from "@/core/finance";
import { type Paise, sum } from "@/core/money";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { customerMoney } from "@/modules/payments/queries";
import { Booking } from "./model";
import { listMyBookings, type MyBookingRow } from "./queries";

/** The customer's start page (CUS-04). Fields are listed by hand: no cost, no margin, nothing of a vendor (SEC-03). */
export interface CustomerOverview {
  all: MyBookingRow[];
  /** agreed and still to come, the nearest first */
  upcoming: MyBookingRow[];
  /** quotations that wait for the customer's answer */
  waiting: number;
  confirmed: number;
  /** over all agreed bookings that were not cancelled; null while nothing is agreed */
  money: { agreedPaise: Paise; paidPaise: Paise; duePaise: Paise } | null;
}

const CONFIRMED: ReadonlySet<MyBookingRow["step"]> = new Set(["confirmed", "preparation", "event_day", "completed"]);

export async function getMyOverview(customer: BusinessContext & { customerId: Types.ObjectId }, today: LocalDate = toLocalDate()): Promise<CustomerOverview> {
  const all = await listMyBookings(customer);
  const confirmed = all.filter((b) => CONFIRMED.has(b.step));
  return {
    all,
    upcoming: confirmed
      .filter((b) => b.step !== "completed" && b.eventDate !== null && b.eventDate >= today)
      .sort((a, b) => a.eventDate!.localeCompare(b.eventDate!)),
    waiting: all.filter((b) => b.step === "quotation_ready").length,
    confirmed: confirmed.length,
    money: all.length > 0 ? await moneyOf(customer) : null,
  };
}

async function moneyOf(customer: BusinessContext & { customerId: Types.ObjectId }): Promise<CustomerOverview["money"]> {
  await connectDb();
  const rows = (await scoped(Booking, customer).find({ customerId: customer.customerId, agreedPricePaise: { $ne: null } })).filter((b) => !isCancelled(b.status));
  if (rows.length === 0) return null;
  const payments = await customerMoney(customer, rows.map((b) => b._id));
  // Only the customer's side is read from the figures, so the owner's side stays empty.
  const figures = rows.map((b) =>
    bookingFigures({
      status: b.status,
      eventDate: (b.eventDate ?? "") as LocalDate,
      price: { grossPaise: sum([b.agreedPricePaise!, feesTotal(b.fees)]), discountPaise: 0, taxPaise: 0 },
      cancellationChargePaise: null,
      payments: payments.get(b._id.toHexString()) ?? [],
      vendors: [],
      commissions: [],
      expensesPaise: 0,
    }),
  );
  return {
    agreedPaise: sum(figures.map((f) => f.agreedPaise)),
    paidPaise: sum(figures.map((f) => f.receivedPaise - f.refundedPaise)),
    duePaise: sum(figures.map((f) => Math.max(0, f.customerOutstandingPaise))),
  };
}