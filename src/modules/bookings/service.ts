import type { Types } from "mongoose";
import { moveBooking } from "@/core/workflow";
import type { BusinessContext } from "@/lib/db/scoped";
import { Booking, type BookingDoc, StatusHistory } from "./model";

type NewCase = Pick<BookingDoc, "enquiryNumber" | "customerId" | "enquiryId" | "locale" | "eventTypeId" | "eventDate" | "guestCount" | "services"> & {
  /** null when a visitor without an account sent it */
  userId: Types.ObjectId | null;
};

/**
 * Opens the booking case of a new enquiry at ENQUIRY_SUBMITTED, with its first history row (D-073).
 * Call inside the transaction that creates the enquiry.
 */
export async function openBookingCase(ctx: BusinessContext, input: NewCase, at: Date): Promise<Types.ObjectId> {
  const { userId, ...fields } = input;
  const move = moveBooking({ from: "DRAFT", to: "ENQUIRY_SUBMITTED", actor: "customer" });
  const [booking] = await Booking.create([{ ...fields, businessId: ctx.businessId, createdBy: userId, status: move.to, statusChangedAt: at }]);
  if (!booking) throw new Error("booking case was not created");
  await StatusHistory.create([
    {
      businessId: ctx.businessId,
      bookingId: booking._id,
      from: move.from,
      to: move.to,
      actorUserId: userId,
      actorRole: move.actor,
      note: move.reason,
      isCorrection: move.isCorrection,
      at,
    },
  ]);
  return booking._id;
}
