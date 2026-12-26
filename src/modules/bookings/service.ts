import { Types } from "mongoose";
import { eventWindow, isLocalTime, type LocalDate } from "@/core/dates";
import { isCancelled } from "@/core/finance";
import { AppError, conflict, notFound } from "@/core/errors";
import { type BookingActor, type BookingFacts, type BookingMove, type BookingStatus, moveBooking } from "@/core/workflow";
import { datesBetween } from "@/core/vendor-work";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { updateVersioned } from "@/lib/db/versioned";
import { cleanText } from "@/lib/sanitize";
import { sendQueuedEmails } from "@/modules/notifications/service";
import { findPersonName } from "@/modules/customers/queries";
import type { QuotationDocument } from "@/modules/quotations/document";
import { issueNumber, recordAudit } from "@/modules/system/service";
import { Booking, type BookingDoc, BookingSnapshot, CalendarBlock, ChangeRequest, type ChangeRequestDoc, StatusHistory } from "./model";
import { tellCustomer, tellOwner } from "./notices";
import { findCaseChoices } from "./queries";
import { CANCEL_REQUESTS, CHANGEABLE, type ChangeKind } from "./constants";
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

/**
 * The owner corrects or completes the event details of a case that is still open. Call inside a
 * transaction; saveDetails() in stages.ts does, and moves the vendors' days along.
 */
export async function writeCaseDetails(owner: OwnerContext, input: CaseDetailsInput): Promise<void> {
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
}

/**
 * Freezes an accepted price (WF-06): a new snapshot, the figures copied to the booking, and for a first
 * acceptance the step to Awaiting Advance. Rates that change later never reach it. Call inside the
 * transaction of the acceptance.
 */
export async function recordAcceptedPrice(
  ctx: BusinessContext,
  booking: BookingDoc,
  accepted: {
    revisionId: Types.ObjectId;
    changeRequestId: Types.ObjectId | null;
    document: QuotationDocument;
    costs: unknown;
    configVersion: string;
    acceptedBy: Types.ObjectId;
    actor: CaseActor;
    note?: string;
    at: Date;
  },
): Promise<BookingDoc> {
  const { at } = accepted;
  // A snapshot can never be changed, so it holds no name or phone number that may have to go one day (SEC-12).
  const { customer: _contact, ...document } = accepted.document;
  const { grossPaise, discountPaise, taxPaise, totalPaise } = document.totals;
  const seq = booking.snapshotSeq + 1;
  const [snapshot] = await BookingSnapshot.create([
    {
      businessId: ctx.businessId,
      createdBy: accepted.acceptedBy,
      bookingId: booking._id,
      seq,
      quotationRevisionId: accepted.revisionId,
      changeRequestId: accepted.changeRequestId,
      acceptedAt: at,
      acceptedBy: accepted.acceptedBy,
      configVersion: accepted.configVersion,
      document,
      costs: accepted.costs,
      grossPaise,
      discountPaise,
      taxPaise,
      agreedPaise: totalPaise,
    },
  ]);
  if (!snapshot) throw new Error("snapshot was not created");
  const set = {
    currentSnapshotId: snapshot._id,
    snapshotSeq: seq,
    agreedPricePaise: totalPaise,
    grossPricePaise: grossPaise,
    discountPaise,
    taxPaise,
    advanceRequiredPaise: document.advancePaise,
    guestCount: document.event.guests,
  };
  if (booking.status !== "QUOTATION_SENT") return changeCase(ctx, booking, set);
  return moveCase(ctx, booking, "AWAITING_ADVANCE", { actor: accepted.actor, facts: { quotationExpired: false }, note: accepted.note, set, at });
}

const MAX_OPEN_CHANGES = 5;

/**
 * Writes down a wish for a change. It changes nothing by itself: the owner answers with a new
 * quotation, and only accepting that one changes the agreed price (WF-06). Phase 9 calls it with
 * source "rsvp" when a guest list differs from the booking.
 */
export async function askForChange(
  ctx: BusinessContext,
  who: { source: "customer" | "rsvp"; userId: Types.ObjectId | null; customerId?: Types.ObjectId },
  input: { bookingId: string; kind: ChangeKind; guests: number | null; note: string },
): Promise<void> {
  const emails = await withTransaction(async () => {
    const booking = await loadCase(ctx, input.bookingId, who.customerId ? { customerId: who.customerId } : undefined);
    if (!CHANGEABLE.has(booking.status)) throw new AppError("ILLEGAL_TRANSITION");
    const open = await scoped(ChangeRequest, ctx).countDocuments({ bookingId: booking._id, status: "open" });
    if (open >= MAX_OPEN_CHANGES) throw new AppError("QUOTA_EXCEEDED");
    const note = cleanText(input.note, { multiline: true, maxLength: 1000 });
    const guests = input.kind === "guest_count" ? input.guests : null;
    await ChangeRequest.create([
      { businessId: ctx.businessId, createdBy: who.userId, bookingId: booking._id, source: who.source, kind: input.kind, guests, note },
    ]);
    // Two requests at the same moment both count, and an open page of the owner notices them.
    await changeCase(ctx, booking, {});
    const name = await findPersonName(ctx, booking.customerId);
    return tellOwner(ctx, booking, "changesRequested", { name, note: guests ? `${guests}. ${note}` : note });
  });
  await sendQueuedEmails(ctx, emails);
}

/** The customer asks to cancel. Nothing is cancelled by it: the owner decides, with the charge (D-038). */
export async function askToCancel(me: OwnerContext & { customerId: Types.ObjectId }, input: { bookingId: string; reason: string }): Promise<void> {
  const emails = await withTransaction(async () => {
    const booking = await loadCase(me, input.bookingId, { customerId: me.customerId });
    if (booking.cancellation?.status === "requested") return []; // a second tap
    if (!CANCEL_REQUESTS.has(booking.status)) throw new AppError("ILLEGAL_TRANSITION");
    const reason = cleanText(input.reason, { multiline: true, maxLength: 1000 });
    await changeCase(me, booking, {
      cancellation: { status: "requested", requestedAt: new Date(), requestedBy: "customer", reason, chargePaise: null, decidedAt: null, decidedBy: null, note: null },
    });
    return tellOwner(me, booking, "cancellationRequested", { name: await findPersonName(me, booking.customerId), reason });
  });
  await sendQueuedEmails(me, emails);
}

/** The owner cannot do it; the customer reads why, and the agreement stays as it is. */
export async function declineChange(owner: OwnerContext, input: { id: string; answer: string }): Promise<void> {
  const emails = await withTransaction(async () => {
    const request = (await scoped(ChangeRequest, owner).findById(input.id)) as ChangeRequestDoc | null;
    if (!request) throw notFound();
    if (request.status !== "open") throw conflict();
    const answer = cleanText(input.answer, { multiline: true, maxLength: 1000 });
    await updateVersioned<ChangeRequestDoc>(ChangeRequest, owner, request._id, request.version, { $set: { status: "declined", answer } });
    return tellCustomer(owner, await loadCase(owner, request.bookingId), "changeDeclined", { note: answer });
  });
  await sendQueuedEmails(owner, emails);
}

/** The booking is over, so open wishes for a change are closed. Call inside a transaction. */
export async function declineOpenChanges(ctx: BusinessContext, bookingId: Types.ObjectId): Promise<void> {
  await ChangeRequest.updateMany({ businessId: ctx.businessId, bookingId, status: { $in: ["open", "quoted"] } }, { $set: { status: "declined" }, $inc: { version: 1 } });
}

/** The owner takes no more events on these days (IMP-12). Bookings that are already there stay. */
export async function blockDays(owner: OwnerContext, input: { from: LocalDate; to: LocalDate; reason: string }): Promise<void> {
  const reason = cleanText(input.reason, { maxLength: 200 }) || null;
  await withTransaction(async () => {
    const dates = datesBetween(input.from, input.to);
    const before = await scoped(CalendarBlock, owner).find({ date: { $in: dates } });
    await CalendarBlock.updateMany({ businessId: owner.businessId, date: { $in: dates }, archivedAt: null }, { $set: { reason }, $inc: { version: 1 } });
    const have = new Set(before.map((b) => b.date));
    const fresh = dates.filter((d) => !have.has(d));
    if (fresh.length > 0) await CalendarBlock.insertMany(fresh.map((date) => ({ businessId: owner.businessId, createdBy: owner.userId, date, reason })));
    await recordAudit(owner, {
      actorUserId: owner.userId,
      actorRole: "owner",
      category: "settings",
      action: "calendar.daysClosed",
      entity: "calendarBlock",
      after: { from: input.from, to: input.to, reason },
    });
  });
}

/** Opens a day again. */
export async function openDay(owner: OwnerContext, id: string): Promise<void> {
  await withTransaction(async () => {
    const row = await CalendarBlock.findOneAndUpdate(
      { _id: id, businessId: owner.businessId, archivedAt: null },
      { $set: { archivedAt: new Date() }, $inc: { version: 1 } },
    ).lean();
    if (!row) throw notFound();
    await recordAudit(owner, {
      actorUserId: owner.userId,
      actorRole: "owner",
      category: "settings",
      action: "calendar.dayOpened",
      entity: "calendarBlock",
      entityId: id,
      after: { date: row.date },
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
    // The reports read the charge of a cancelled booking, so it is cancelled only with one (§16.2).
    if (isCancelled(input.to) && booking.cancellation?.status !== "approved") {
      throw new AppError("VALIDATION", { fieldErrors: { to: "booking.errors.useCancel" } });
    }
    await moveCase(owner, booking, input.to, {
      actor: { role: "owner", userId: owner.userId },
      correction: true,
      reason: cleanText(input.reason, { maxLength: 500 }),
      facts: { hasAcceptedPrice: booking.currentSnapshotId !== null },
    });
  });
}
