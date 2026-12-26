import { Types } from "mongoose";
import { AppError, notFound } from "@/core/errors";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { cleanText } from "@/lib/sanitize";
import { Booking, type BookingDoc } from "@/modules/bookings/model";
import { caseNumber } from "@/modules/bookings/notices";
import { finishUpload, type MediaOwner, removeAsset } from "@/modules/media/service";
import { notify, sendQueuedEmails } from "@/modules/notifications/service";
import { Review } from "./model";
import type { ReviewInput } from "./schema";

type Me = BusinessContext & { userId: Types.ObjectId; customerId: Types.ObjectId; locale: "en" | "bn" };

const done = () => new AppError("DUPLICATE", { messageKey: "reviews.errors.already" });

/**
 * A customer's review of their own completed booking, once (REV-01). It waits for the owner before
 * anybody else reads it, and its words and stars can never be changed again, by nobody.
 */
export async function submitReview(me: Me, input: ReviewInput): Promise<void> {
  const mine = { _id: new Types.ObjectId(input.bookingId), customerId: me.customerId };
  const seen = (await scoped(Booking, me).findOne(mine)) as BookingDoc | null;
  if (!seen) throw notFound();
  if (seen.status !== "COMPLETED") throw new AppError("ILLEGAL_TRANSITION", { messageKey: "reviews.errors.notYet" });
  if (await scoped(Review, me).exists({ bookingId: seen._id })) throw done();
  const booked = new Set(seen.services.map((s) => s.categoryId.toHexString()));
  if (input.services.some((s) => !booked.has(s.categoryId))) throw new AppError("VALIDATION");

  const files: MediaOwner = { businessId: me.businessId, userId: me.userId, ownerKind: "customer", ownerId: me.customerId };
  const photos: Types.ObjectId[] = [];
  let emails: Types.ObjectId[];
  try {
    for (const id of new Set(input.photoIds)) photos.push((await finishUpload(files, new Types.ObjectId(id), "review_photo"))._id);
    emails = await withTransaction(async () => {
      const booking = (await scoped(Booking, me).findOne({ ...mine, status: "COMPLETED" })) as BookingDoc | null;
      if (!booking) throw notFound();
      if (await scoped(Review, me).exists({ bookingId: booking._id })) throw done();
      const name = cleanText(input.name, { maxLength: 100 });
      await Review.create([
        {
          businessId: me.businessId,
          createdBy: me.userId,
          source: "customer",
          status: "pending",
          bookingId: booking._id,
          customerId: me.customerId,
          displayName: name,
          eventTypeId: booking.eventTypeId ?? null,
          overall: input.overall,
          perService: input.services.map((s) => ({ categoryId: new Types.ObjectId(s.categoryId), rating: s.rating })),
          text: cleanText(input.text, { multiline: true, maxLength: 1500 }),
          photoAssetIds: photos,
          locale: me.locale,
        },
      ]);
      return notify(me, "newReview", { to: "owner", params: { name, number: caseNumber(booking), rating: String(input.overall) }, link: "/admin/reviews" });
    });
  } catch (error) {
    for (const id of photos) await removeAsset(files, id);
    throw error;
  }
  await sendQueuedEmails(me, emails);
}

/**
 * When personal details are removed (SEC-12): name, words and photos go and the review is not shown
 * any more. The stars stay, because they are part of how vendors did. Inside the caller's transaction.
 */
export async function forgetReviews(ctx: BusinessContext, customerId: Types.ObjectId): Promise<void> {
  await Review.updateMany(
    { businessId: ctx.businessId, customerId },
    {
      $set: { displayName: "-", text: "-", photoAssetIds: [], status: "hidden", featured: false, hiddenReason: "The customer's account was deleted.", reply: { text: null, at: null }, createdBy: null },
      $inc: { version: 1 },
    },
    { overwriteImmutable: true },
  );
}
