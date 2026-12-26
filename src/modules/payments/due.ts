import { compareLocalDates, type LocalDate } from "@/core/dates";
import { balanceDueOn, countsInPeriod } from "@/core/finance";
import { sum } from "@/core/money";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { Booking, type BookingDoc } from "@/modules/bookings/model";
import { getBookingRules } from "@/modules/business/queries";
import { Customer } from "@/modules/customers/model";
import { customerMoney, customerSide } from "./queries";

/** Owner only: one booking whose customer still has to pay, or gets money back. */
export interface CustomerAccount {
  bookingId: string;
  number: string;
  customerId: string;
  customer: string;
  /** E.164; empty for a customer whose details were deleted */
  phone: string;
  locale: "en" | "bn";
  event: { en: string; bn: string };
  eventDate: LocalDate | null;
  /** last day to pay; null while the event has no day */
  dueOn: LocalDate | null;
  /** below zero: the business owes the customer */
  outstandingPaise: number;
  overdue: boolean;
}

/**
 * Every open customer account, the earliest event first. The list behind "Customer outstanding", the
 * overdue payments and the reminders. A price that was accepted without an advance is not a debt yet.
 */
export async function openCustomerAccounts(ctx: BusinessContext, today: LocalDate): Promise<CustomerAccount[]> {
  await connectDb();
  const priced = { $or: [{ agreedPricePaise: { $ne: null } }, { "cancellation.chargePaise": { $ne: null } }] };
  const all = (await scoped(Booking, ctx).find(priced).sort({ eventDate: 1, _id: 1 })) as BookingDoc[];
  const rows = all.filter((b) => countsInPeriod({ status: b.status, eventDate: "" }, { from: null, to: null }, "projection"));
  const [money, rules, people] = await Promise.all([
    customerMoney(ctx, rows.map((b) => b._id)),
    getBookingRules(ctx),
    scoped(Customer, ctx, { includeArchived: true }).find({ _id: { $in: rows.map((b) => b.customerId) } }),
  ]);
  const customerOf = new Map(people.map((p) => [p._id.toHexString(), p]));
  return rows.flatMap((b): CustomerAccount[] => {
    const id = b._id.toHexString();
    const { duePaise: outstandingPaise } = customerSide(b, money.get(id) ?? []);
    if (outstandingPaise === 0) return [];
    const customer = customerOf.get(b.customerId.toHexString());
    const dueOn = balanceDueOn(b.eventDate ?? null, rules.balanceDueDays);
    return [
      {
        bookingId: id,
        number: b.bookingNumber ?? b.enquiryNumber,
        customerId: b.customerId.toHexString(),
        customer: customer?.name ?? "",
        phone: customer?.phone ?? "",
        locale: b.locale,
        event: { en: b.eventName?.en ?? "", bn: b.eventName?.bn ?? "" },
        eventDate: b.eventDate ?? null,
        dueOn,
        outstandingPaise,
        overdue: outstandingPaise > 0 && dueOn !== null && compareLocalDates(dueOn, today) < 0,
      },
    ];
  });
}

export const customersStillPay = (accounts: readonly CustomerAccount[]): number => sum(accounts.map((a) => Math.max(0, a.outstandingPaise)));
