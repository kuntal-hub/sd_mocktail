import type { Types } from "mongoose";
import type { BusinessContext } from "@/lib/db/scoped";
import { scoped } from "@/lib/db/scoped";
import { updateVersioned } from "@/lib/db/versioned";
import type { BookingDoc } from "@/modules/bookings/model";
import { changeCase, loadCase } from "@/modules/bookings/service";
import { TastingRequest, type TastingDoc } from "./model";

/** The charge of a tasting as a line on its booking (D-037). Both functions belong inside the caller's transaction. */
const keyOf = (id: Types.ObjectId) => `tasting:${id.toHexString()}`;

/** A charge that does not count towards the bill comes on top of it. */
export async function addTastingFee(ctx: BusinessContext, booking: BookingDoc, tastingId: Types.ObjectId, amountPaise: number): Promise<BookingDoc> {
  const fee = { key: keyOf(tastingId), label: { en: "Food tasting", bn: "খাবার চেখে দেখা" }, amountPaise, voidedAt: null };
  return changeCase(ctx, booking, { fees: [...booking.fees, fee] });
}

/** The payment was entered by mistake: the tasting is unpaid again, and its line on the bill counts no longer. */
export async function undoTastingPayment(ctx: BusinessContext, payment: { _id: Types.ObjectId; bookingId: Types.ObjectId }): Promise<void> {
  const row = (await scoped(TastingRequest, ctx).findOne({ paymentId: payment._id })) as TastingDoc | null;
  if (!row) return;
  await updateVersioned(TastingRequest, ctx, row._id, row.version, { $set: { paymentId: null } });
  const booking = await loadCase(ctx, payment.bookingId);
  const mine = (f: { key: string; voidedAt?: Date | null }) => f.key === keyOf(row._id) && !f.voidedAt;
  if (booking.fees.some(mine)) await changeCase(ctx, booking, { fees: booking.fees.map((f) => (mine(f) ? { ...f, voidedAt: new Date() } : f)) });
}