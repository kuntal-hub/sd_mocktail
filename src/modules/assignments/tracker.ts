import { Types } from "mongoose";
import { localToUtc, toLocalDate } from "@/core/dates";
import { AppError, notFound } from "@/core/errors";
import type { BookingStatus } from "@/core/workflow";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { cleanText } from "@/lib/sanitize";
import { Booking, type BookingDoc } from "@/modules/bookings/model";
import { finishUpload, type MediaOwner, removeAsset } from "@/modules/media/service";
import { sendQueuedEmails } from "@/modules/notifications/service";
import { recordAudit } from "@/modules/system/service";
import { TrackerUpdate, type TrackerUpdateDoc } from "./model";
import type { CorrectionForm, DayForm } from "./schema";
import { tellProgress } from "./service";
import { standing, stepsOfEvent } from "./tracker-queries";

type OwnerContext = BusinessContext & { userId: Types.ObjectId };
const RUNNING: ReadonlySet<BookingStatus> = new Set(["CONFIRMED", "VENDOR_ASSIGNED", "PREPARATION", "IN_PROGRESS"]);

/** The owner reports a step themselves, or adds a photo for the customer (TRK-02). */
export async function reportDay(owner: OwnerContext, input: DayForm): Promise<void> {
  const files: MediaOwner = { businessId: owner.businessId, userId: owner.userId, ownerKind: "business", ownerId: owner.businessId };
  const bookingId = new Types.ObjectId(input.bookingId);
  const open = async (): Promise<BookingDoc> => {
    const booking = (await scoped(Booking, owner).findById(bookingId)) as BookingDoc | null;
    if (!booking) throw notFound();
    if (!RUNNING.has(booking.status)) throw new AppError("ILLEGAL_TRANSITION");
    if (input.step !== "progress_note" && !stepsOfEvent(booking).includes(input.step)) throw new AppError("ILLEGAL_TRANSITION");
    return booking;
  };
  await open();
  const note = cleanText(input.note, { multiline: true, maxLength: 500 });
  if (input.step === "progress_note" && !note && !input.photoAssetId) throw new AppError("VALIDATION", { fieldErrors: { note: "validation.required" } });
  const asset = input.photoAssetId ? await finishUpload(files, new Types.ObjectId(input.photoAssetId), "event_photo") : null;
  let emails: Types.ObjectId[];
  try {
    emails = await withTransaction(async () => {
      const booking = await open();
      const rows = (await scoped(TrackerUpdate, owner).find({ bookingId })) as TrackerUpdateDoc[];
      // A vendor may have reported the step a moment ago: then this is a note to it.
      const known = input.step !== "progress_note" && standing(rows).some((r) => r.step === input.step);
      if (known && !note && !asset) return [];
      const step = known ? "progress_note" : input.step;
      await TrackerUpdate.create([
        { businessId: owner.businessId, createdBy: owner.userId, bookingId, step, note, photoAssetId: asset?._id ?? null, actorUserId: owner.userId, actorRole: "owner", at: new Date() },
      ]);
      return step === "progress_note" ? [] : tellProgress(owner, booking, step);
    });
  } catch (error) {
    if (asset) await removeAsset(files, asset._id);
    throw error;
  }
  await sendQueuedEmails(owner, emails);
}

/**
 * Takes a report back, or puts its time right (TRK-03). What was reported stays as it is; a new row
 * says what counts now, who corrected it and why.
 */
export async function correctUpdate(owner: OwnerContext, input: CorrectionForm): Promise<void> {
  const reason = cleanText(input.reason, { multiline: true, maxLength: 300 });
  await withTransaction(async () => {
    const row = (await scoped(TrackerUpdate, owner).findById(input.id)) as TrackerUpdateDoc | null;
    if (!row) throw notFound();
    const siblings = (await scoped(TrackerUpdate, owner).find({ bookingId: row.bookingId })) as TrackerUpdateDoc[];
    if (!standing(siblings).some((r) => r._id.equals(row._id))) throw new AppError("ILLEGAL_TRANSITION");
    const at = input.how === "time" ? localToUtc(toLocalDate(row.at), input.time) : row.at;
    if (at > new Date()) throw new AppError("VALIDATION", { fieldErrors: { time: "validation.time" } });
    await TrackerUpdate.create([
      {
        businessId: owner.businessId,
        createdBy: owner.userId,
        bookingId: row.bookingId,
        assignmentId: row.assignmentId ?? null,
        step: row.step,
        note: row.note,
        photoAssetId: row.photoAssetId ?? null,
        // Whose report it is does not change: a vendor's photo must not become one for the customer.
        actorUserId: row.actorUserId,
        actorRole: row.actorRole,
        at,
        correctsId: row._id,
        correctionReason: reason,
        withdrawn: input.how === "undo",
      },
    ]);
    await recordAudit(owner, {
      actorUserId: owner.userId,
      actorRole: "owner",
      category: "status",
      action: input.how === "undo" ? "tracker.taken_back" : "tracker.time_corrected",
      entity: "booking",
      entityId: row.bookingId.toHexString(),
      before: { step: row.step, at: row.at.toISOString() },
      after: { step: row.step, at: at.toISOString(), reason },
    });
  });
}
