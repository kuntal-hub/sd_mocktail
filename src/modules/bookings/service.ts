import { Types } from "mongoose";
import { eventWindow, isLocalTime } from "@/core/dates";
import { AppError, conflict, notFound } from "@/core/errors";
import { type BookingActor, type BookingFacts, type BookingMove, type BookingStatus, moveBooking } from "@/core/workflow";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { updateVersioned } from "@/lib/db/versioned";
import { cleanText } from "@/lib/sanitize";
import { issueNumber, recordAudit } from "@/modules/system/service";
import { Booking, type BookingDoc, StatusHistory } from "./model";
import { findCaseChoices } from "./queries";
import type { CaseDetailsInput, CaseServiceInput } from "./schema";

export type OwnerContext = BusinessContext & { userId: Types.ObjectId };

/** Who makes a change, for the history row. A guest has no user. */
export interface CaseActor {
  role: BookingActor;
  userId: Types.ObjectId | null;
}

export type CaseService = BookingDoc["services"][number];

type NewCase = Pick<BookingDoc, "enquiryNumber" | "customerId" | "enquiryId" | "locale" | "eventTypeId" | "eventDate" | "guestCount"> & {
  sentBy: CaseActor;
  eventName: { en: string; bn: string };
  startTime?: string | null;
  endTime?: string | null;
  place: string;
  zoneId?: Types.ObjectId | null;
  services: CaseService[];
};

/**
 * Opens the booking case of a new enquiry at ENQUIRY_SUBMITTED, with its first history row and its
 * SD-BK number (D-073, D-210). Call inside the transaction that creates the enquiry; use
 * createEnquiry() of the enquiries module, which does both.
 */
export async function openBookingCase(ctx: BusinessContext, input: NewCase, at: Date): Promise<{ id: Types.ObjectId; number: string }> {
  const { sentBy, startTime = null, endTime = null, ...fields } = input;
  const move = moveBooking({ from: "DRAFT", to: "ENQUIRY_SUBMITTED", actor: sentBy.role });
  const { number } = await issueNumber(ctx, "BK", at);
  const [booking] = await Booking.create([
    {
      ...fields,
      startTime,
      endTime,
      ...eventInstants(input.eventDate ?? null, startTime, endTime),
      bookingNumber: number,
      businessId: ctx.businessId,
      createdBy: sentBy.userId,
      status: move.to,
      statusChangedAt: at,
      ownerUnread: sentBy.role !== "owner",
    },
  ]);
  if (!booking) throw new Error("booking case was not created");
  await writeHistory(ctx, booking._id, move, sentBy.userId, null, at);
  return { id: booking._id, number };
}

/** The exact start and end, once the date and both times are known. */
export function eventInstants(eventDate: string | null, startTime: string | null, endTime: string | null) {
  if (!eventDate || !isLocalTime(startTime) || !isLocalTime(endTime)) return { startsAt: null, endsAt: null };
  const { startsAt, endsAt } = eventWindow({ eventDate, startTime, endTime });
  return { startsAt, endsAt };
}

async function writeHistory(
  ctx: BusinessContext,
  bookingId: Types.ObjectId,
  move: BookingMove,
  actorUserId: Types.ObjectId | null,
  note: string | null,
  at: Date,
): Promise<void> {
  await StatusHistory.create([
    {
      businessId: ctx.businessId,
      bookingId,
      from: move.from,
      to: move.to,
      actorUserId,
      actorRole: move.actor,
      note: note ?? move.reason,
      isCorrection: move.isCorrection,
      at,
    },
  ]);
}

export interface MoveOptions {
  actor: CaseActor;
  facts?: BookingFacts;
  reason?: string;
  /** what the history says when the move itself needs no reason */
  note?: string;
  correction?: boolean;
  /** other fields that change with the status */
  set?: Record<string, unknown>;
  at?: Date;
}

/**
 * The only way a booking changes its status: core/workflow decides, then the status and its history
 * row are written together. Someone who changed the booking in between causes a CONFLICT (IMP-15).
 * Call inside a transaction; returns the booking as it is now.
 */
export async function moveCase(
  ctx: BusinessContext,
  booking: Pick<BookingDoc, "_id" | "status" | "version">,
  to: BookingStatus,
  { actor, facts, reason, note, correction, set = {}, at = new Date() }: MoveOptions,
): Promise<BookingDoc> {
  const move = moveBooking({ from: booking.status, to, actor: actor.role, facts, reason, correction });
  const updated = await Booking.findOneAndUpdate(
    { _id: booking._id, businessId: ctx.businessId, status: booking.status, version: booking.version },
    { $set: { ...set, status: move.to, statusChangedAt: at }, $inc: { version: 1 } },
    { returnDocument: "after", runValidators: true },
  ).lean<BookingDoc>();
  if (!updated) throw conflict();
  await writeHistory(ctx, booking._id, move, actor.userId, note ? cleanText(note, { maxLength: 500 }) : null, at);
  if (move.isCorrection || move.advanceOverridden) {
    await recordAudit(ctx, {
      actorUserId: actor.userId,
      actorRole: "owner",
      category: "status",
      action: move.isCorrection ? "booking.statusCorrected" : "booking.confirmedWithoutAdvance",
      entity: "booking",
      entityId: booking._id.toHexString(),
      changes: [
        { field: "status", from: move.from, to: move.to },
        { field: "reason", from: null, to: move.reason },
      ],
    });
  }
  return updated;
}

/** Changes fields of a booking without a new status, with the same protection against two editors. */
export async function changeCase(
  ctx: BusinessContext,
  booking: Pick<BookingDoc, "_id" | "version">,
  set: Record<string, unknown>,
): Promise<BookingDoc> {
  return updateVersioned<BookingDoc>(Booking, ctx, booking._id, booking.version, { $set: set });
}

/** The booking for a change, inside the transaction. NOT_FOUND also for another business's booking. */
export async function loadCase(ctx: BusinessContext, id: Types.ObjectId | string, owner?: { customerId: Types.ObjectId }): Promise<BookingDoc> {
  const row = await scoped(Booking, ctx).findOne({ _id: id, ...(owner ?? {}) });
  if (!row) throw notFound();
  return row as BookingDoc;
}

/**
 * The owner opens a new enquiry: it is read, and the case moves to Under Review (WF-T02). Opening it
 * again, or from two devices at once, changes nothing more.
 */
export async function openEnquiry(owner: OwnerContext, enquiryId: string): Promise<void> {
  try {
    await withTransaction(async () => {
      const booking = (await scoped(Booking, owner).findOne({ enquiryId })) as BookingDoc | null;
      if (!booking) throw notFound();
      if (booking.status === "ENQUIRY_SUBMITTED") {
        await moveCase(owner, booking, "UNDER_REVIEW", { actor: { role: "owner", userId: owner.userId }, set: { ownerUnread: false } });
      } else if (booking.ownerUnread) {
        await changeCase(owner, booking, { ownerUnread: false });
      }
    });
  } catch (error) {
    if (error instanceof AppError && error.code === "CONFLICT") return; // opened on another device just now
    throw error;
  }
}

/** Turns chosen categories and services into what a booking keeps. An unknown choice is refused. */
export async function readCaseServices(ctx: BusinessContext, chosen: CaseServiceInput[]): Promise<CaseService[]> {
  const { categories, services } = await findCaseChoices(ctx);
  const rows = chosen.map((c) => {
    const category = categories.find((x) => x.id === c.categoryId);
    const service = c.serviceId ? services.find((s) => s.id === c.serviceId && s.categoryId === c.categoryId) : null;
    if (!category || (c.serviceId && !service)) throw new AppError("VALIDATION", { fieldErrors: { services: "validation.chooseOne" } });
    return {
      key: category.slug,
      serviceId: service ? new Types.ObjectId(service.id) : null,
      categoryId: new Types.ObjectId(category.id),
      name: service?.name ?? category.name,
      // The catalogue's own setting is the usual answer; without a service the owner decides (WF-05).
      fulfilment: c.fulfilment || (service?.fulfilment ?? null),
    };
  });
  if (new Set(rows.map((r) => r.key)).size !== rows.length) {
    throw new AppError("VALIDATION", { fieldErrors: { services: "booking.errors.serviceTwice" } });
  }
  return rows as CaseService[];
}

/** The owner corrects or completes the event details of a case that is still open. */
export async function saveCaseDetails(owner: OwnerContext, input: CaseDetailsInput): Promise<void> {
  await withTransaction(async () => {
    const booking = await loadCase(owner, input.id);
    if (["COMPLETED", "CANCELLED", "REFUND_PENDING", "REFUNDED"].includes(booking.status)) throw new AppError("ILLEGAL_TRANSITION");
    const { eventTypes, zones } = await findCaseChoices(owner);
    const eventType = eventTypes.find((e) => e.id === input.eventTypeId);
    if (!eventType) throw new AppError("VALIDATION", { fieldErrors: { eventTypeId: "validation.chooseOne" } });
    if (input.zoneId && !zones.some((z) => z.id === input.zoneId)) {
      throw new AppError("VALIDATION", { fieldErrors: { zoneId: "validation.chooseOne" } });
    }
    const after = {
      eventTypeId: new Types.ObjectId(eventType.id),
      eventName: eventType.name,
      eventDate: input.eventDate || null,
      startTime: input.startTime || null,
      endTime: input.endTime || null,
      ...eventInstants(input.eventDate || null, input.startTime || null, input.endTime || null),
      place: cleanText(input.place, { maxLength: 200 }),
      guestCount: input.guestCount,
      zoneId: input.zoneId ? new Types.ObjectId(input.zoneId) : null,
      services: await readCaseServices(owner, input.services),
    };
    await changeCase(owner, { _id: booking._id, version: input.version }, after);
    const readable = (b: Pick<BookingDoc, "eventDate" | "startTime" | "endTime" | "place" | "guestCount" | "services">) => ({
      eventDate: b.eventDate ?? null,
      startTime: b.startTime ?? null,
      endTime: b.endTime ?? null,
      place: b.place,
      guestCount: b.guestCount ?? null,
      services: b.services.map((s) => `${s.name?.en ?? s.key}${s.fulfilment ? ` (${s.fulfilment === "vendor" ? "vendor" : "own team"})` : ""}`).join(", "),
    });
    await recordAudit(owner, {
      actorUserId: owner.userId,
      actorRole: "owner",
      category: "content",
      action: "booking.detailsChanged",
      entity: "booking",
      entityId: booking._id.toHexString(),
      before: readable(booking),
      after: readable(after as never),
    });
  });
}

export async function saveCaseNotes(owner: OwnerContext, input: { id: string; version: number; notes: string }): Promise<void> {
  await updateVersioned<BookingDoc>(Booking, owner, input.id, input.version, {
    $set: { ownerNotes: cleanText(input.notes, { multiline: true, maxLength: 5000 }) || null },
  });
}

/** WF-01: the owner puts a wrong status right, with a reason that stays in the history and the log. */
export async function correctStatus(owner: OwnerContext, input: { id: string; version: number; to: BookingStatus; reason: string }): Promise<void> {
  await withTransaction(async () => {
    const booking = await loadCase(owner, input.id);
    if (booking.version !== input.version) throw conflict();
    await moveCase(owner, booking, input.to, {
      actor: { role: "owner", userId: owner.userId },
      correction: true,
      reason: cleanText(input.reason, { maxLength: 500 }),
      facts: { hasAcceptedPrice: booking.currentSnapshotId !== null },
    });
  });
}
