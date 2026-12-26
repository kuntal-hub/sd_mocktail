import { feesTotal } from "@/core/finance";
import { canCancel } from "@/core/workflow";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { tastingPaid } from "@/modules/payments/queries";
import { Booking, type BookingDoc } from "./model";

const HOLDS_DATE: ReadonlySet<BookingDoc["status"]> = new Set(["CONFIRMED", "VENDOR_ASSIGNED", "PREPARATION", "IN_PROGRESS"]);

/**
 * What was paid for tastings that belong to no price of an event that takes place (D-037): all of it
 * while nothing is confirmed, afterwards only what came on top of the bill. It is kept when the booking
 * is closed. Only the customer's own payments are read here, never a cost: a customer's answer to a
 * quotation needs this too, and nothing on that way may touch ./money (SEC-03).
 */
export async function tastingToKeep(ctx: BusinessContext, booking: BookingDoc): Promise<number> {
  const open = canCancel(booking.status) && !HOLDS_DATE.has(booking.status);
  return open ? tastingPaid(ctx, booking._id) : feesTotal(booking.fees);
}

/** Owner only: the same for the page of one booking. */
export async function getTastingToKeep(owner: BusinessContext, id: string): Promise<number> {
  await connectDb();
  const booking = (await scoped(Booking, owner).findById(id)) as BookingDoc | null;
  return booking ? tastingToKeep(owner, booking) : 0;
}
