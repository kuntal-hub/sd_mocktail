import { Types } from "mongoose";
import { toLocalDate } from "@/core/dates";
import { AppError, conflict, notFound } from "@/core/errors";
import { formatINR, sum } from "@/core/money";
import type { NotificationParams, NotificationType } from "@/core/notifications";
import { SERVICE_KEYS } from "@/core/service-types";
import {
  allVendorsAccepted,
  type AssignmentActor,
  type AssignmentStatus,
  type BookingStatus,
  isAcceptedAssignment,
  isOpenAssignment,
  moveAssignment,
  type ServiceFact,
} from "@/core/workflow";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { updateVersioned } from "@/lib/db/versioned";
import type { Locale } from "@/lib/i18n/routing";
import { getTranslator } from "@/lib/i18n/translator";
import { cleanText } from "@/lib/sanitize";
import type { BookingDoc } from "@/modules/bookings/model";
import { dayIn, eventIn, tellCustomer, tellOwner } from "@/modules/bookings/notices";
import { type CaseActor, changeCase, loadCase, moveCase, type OwnerContext } from "@/modules/bookings/service";
import { getBookingRules } from "@/modules/business/queries";
import { finishUpload, removeAsset } from "@/modules/media/service";
import { notify, sendQueuedEmails } from "@/modules/notifications/service";
import { recordAudit } from "@/modules/system/service";
import { Vendor, type VendorDoc } from "@/modules/vendors/model";
import { markAssignmentDays, releaseAssignmentDays } from "@/modules/vendors/service";
import { MAX_WORK_PHOTOS, REPORTABLE, stepsFor, TRACKER_STEP_LABELS, workKey } from "./constants";
import { TrackerUpdate, type TrackerUpdateDoc, VendorAssignment, type VendorAssignmentDoc } from "./model";
import type { ProgressForm, QuoteDecision, QuoteForm, RequestAnswer, VendorRequestInput } from "./schema";
import { standing } from "./tracker-queries";

/** The signed-in vendor, from the session. */
export type VendorSelf = BusinessContext & { userId: Types.ObjectId; vendorId: Types.ObjectId };

const CONFIRMED: ReadonlySet<BookingStatus> = new Set(["CONFIRMED", "VENDOR_ASSIGNED", "PREPARATION", "IN_PROGRESS"]);
const OVER: ReadonlySet<BookingStatus> = new Set(["COMPLETED", "CANCELLED", "REFUND_PENDING", "REFUNDED"]);

// --- Shared steps, all inside the caller's transaction ---

async function moveWork(
  ctx: BusinessContext,
  work: VendorAssignmentDoc,
  to: AssignmentStatus,
  actor: AssignmentActor,
  { reason, bookingConfirmed = false, set = {} }: { reason?: string; bookingConfirmed?: boolean; set?: Record<string, unknown> } = {},
): Promise<VendorAssignmentDoc> {
  moveAssignment({ from: work.status, to, actor, reason, facts: { agreedCostPaise: work.agreedCostPaise ?? null, bookingConfirmed } });
  return updateVersioned<VendorAssignmentDoc>(VendorAssignment, ctx, work._id, work.version, { $set: { ...set, status: to } });
}

/** Tells the vendor, if they have an account. Call inside the transaction. */
export async function tellVendor(
  ctx: BusinessContext,
  booking: BookingDoc,
  work: Pick<VendorAssignmentDoc, "_id" | "vendorId">,
  type: NotificationType,
  extra: (locale: Locale) => NotificationParams | Promise<NotificationParams> = () => ({}),
): Promise<Types.ObjectId[]> {
  const vendor = await scoped(Vendor, ctx, { includeArchived: true }).findById(work.vendorId);
  if (!vendor?.userId) return []; // added by the owner by hand: the owner calls them
  const own = { en: await extra("en"), bn: await extra("bn") };
  return notify(ctx, type, {
    to: vendor.userId,
    params: (locale) => ({ event: eventIn(booking, locale), date: dayIn(booking, locale), ...own[locale] }),
    link: `/vendor/assignments/${work._id.toHexString()}`,
  });
}

const tellOwnerOf = (ctx: BusinessContext, booking: BookingDoc, vendor: Pick<VendorDoc, "businessName">, answer: string) =>
  tellOwner(ctx, booking, "vendorAnswered", { business: vendor.businessName, answer });

/** Which services still have nobody, for the step to "Vendor assigned" and the owner's list. */
export function serviceFacts(booking: Pick<BookingDoc, "services">, work: readonly Pick<VendorAssignmentDoc, "serviceKeys" | "status">[]): (ServiceFact & { key: string })[] {
  return booking.services.map((service) => {
    const theirs = work.filter((w) => w.serviceKeys.includes(workKey(service.key)));
    const best = theirs.find((w) => isAcceptedAssignment(w.status)) ?? theirs.find((w) => isOpenAssignment(w.status)) ?? theirs[0];
    // "Not decided" needs a decision first, so it counts as missing.
    return { key: service.key, needsVendor: service.fulfilment !== "in_house", assignmentStatus: best?.status ?? null };
  });
}

/**
 * After the booking is confirmed, a price is approved or a service changes hands: vendors with an
 * approved price get the job, their day is marked, and when nobody is missing the booking moves to
 * "Vendor assigned". Safe to call again; it does only what is still open.
 */
export async function settleVendors(ctx: BusinessContext, booking: BookingDoc): Promise<{ booking: BookingDoc; emails: Types.ObjectId[] }> {
  if (!CONFIRMED.has(booking.status)) return { booking, emails: [] };
  const emails: Types.ObjectId[] = [];
  const rows = (await scoped(VendorAssignment, ctx).find({ bookingId: booking._id })) as VendorAssignmentDoc[];
  const work: VendorAssignmentDoc[] = [];
  for (const row of rows) {
    if (row.status !== "quote_approved") {
      work.push(row);
      continue;
    }
    work.push(await moveWork(ctx, row, "assigned", "system", { bookingConfirmed: true }));
    if (booking.eventDate) await markAssignmentDays(ctx, { vendorId: row.vendorId, assignmentId: row._id, dates: [booking.eventDate] });
    emails.push(...(await tellVendor(ctx, booking, row, "jobConfirmed")));
  }
  if (booking.status !== "CONFIRMED") return { booking, emails };
  const services = serviceFacts(booking, work);
  if (!allVendorsAccepted(services)) return { booking, emails };
  const moved = await moveCase(ctx, booking, "VENDOR_ASSIGNED", { actor: { role: "system", userId: null }, facts: { services } });
  emails.push(...(await tellCustomer(ctx, moved, "teamReady")));
  return { booking: moved, emails };
}

/** The event has another day: open work moves with it, and the vendors are told. */
export async function moveVendorDays(ctx: BusinessContext, booking: BookingDoc): Promise<Types.ObjectId[]> {
  const rows = (await scoped(VendorAssignment, ctx).find({ bookingId: booking._id })) as VendorAssignmentDoc[];
  const emails: Types.ObjectId[] = [];
  for (const row of rows) {
    if (!isOpenAssignment(row.status) || (row.eventDate ?? null) === (booking.eventDate ?? null)) continue;
    await updateVersioned<VendorAssignmentDoc>(VendorAssignment, ctx, row._id, row.version, { $set: { eventDate: booking.eventDate ?? null } });
    if (isAcceptedAssignment(row.status)) {
      await markAssignmentDays(ctx, { vendorId: row.vendorId, assignmentId: row._id, dates: booking.eventDate ? [booking.eventDate] : [] });
    }
    emails.push(...(await tellVendor(ctx, booking, row, "jobChanged")));
  }
  return emails;
}

/** The daily job reminds every vendor who has a job on this day. */
export async function remindVendors(ctx: BusinessContext, booking: BookingDoc): Promise<Types.ObjectId[]> {
  const rows = (await scoped(VendorAssignment, ctx).find({ bookingId: booking._id, status: { $in: ["assigned", "preparing"] } })) as VendorAssignmentDoc[];
  const emails: Types.ObjectId[] = [];
  for (const row of rows) emails.push(...(await tellVendor(ctx, booking, row, "jobReminder", () => ({ place: booking.place }))));
  return emails;
}

/** The whole booking is cancelled. Vendors read a general reason, never what the customer wrote. */
export async function cancelAllWork(owner: OwnerContext, booking: BookingDoc): Promise<Types.ObjectId[]> {
  const rows = (await scoped(VendorAssignment, owner).find({ bookingId: booking._id })) as VendorAssignmentDoc[];
  const emails: Types.ObjectId[] = [];
  for (const row of rows) {
    if (isOpenAssignment(row.status)) emails.push(...(await cancelWork(owner, booking, row, null)));
  }
  return emails;
}

async function cancelWork(owner: OwnerContext, booking: BookingDoc, work: VendorAssignmentDoc, reason: string | null): Promise<Types.ObjectId[]> {
  const why = reason ?? "The event is cancelled";
  await moveWork(owner, work, "cancelled", "owner", { reason: why, set: { cancelReason: why, cancelledAt: new Date() } });
  await releaseAssignmentDays(owner, work._id);
  return tellVendor(owner, booking, work, "assignmentCancelled", (locale) => ({
    reason: reason ?? (locale === "bn" ? "অনুষ্ঠানটি বাতিল হয়েছে" : "the event is cancelled"),
  }));
}

/** The owner completes the event: work that is still running is finished and approved with it. */
export async function finishAllWork(owner: OwnerContext, booking: BookingDoc): Promise<void> {
  const rows = (await scoped(VendorAssignment, owner).find({ bookingId: booking._id })) as VendorAssignmentDoc[];
  const now = new Date();
  const next = { assigned: "preparing", preparing: "in_progress", in_progress: "completed" } as const;
  for (const row of rows) {
    let work = row;
    if (!isAcceptedAssignment(work.status)) {
      if (isOpenAssignment(work.status)) {
        await moveWork(owner, work, "cancelled", "owner", { reason: "The event is over", set: { cancelReason: "The event is over", cancelledAt: now } });
      }
      continue;
    }
    while (work.status in next) {
      const to = next[work.status as keyof typeof next];
      work = await moveWork(owner, work, to, "owner", to === "completed" ? { set: { completedAt: now } } : {});
    }
    if (!work.completionApprovedAt) {
      await updateVersioned<VendorAssignmentDoc>(VendorAssignment, owner, work._id, work.version, { $set: { completionApprovedAt: now } });
    }
  }
}

// --- The owner ---

async function loadWork(owner: BusinessContext, id: string, version?: number): Promise<VendorAssignmentDoc> {
  const row = (await scoped(VendorAssignment, owner).findById(id)) as VendorAssignmentDoc | null;
  if (!row) throw notFound();
  if (version !== undefined && row.version !== version) throw conflict();
  return row;
}

/** Asks one or more vendors for a price (WF-07). A vendor who is already asked is not asked twice. */
export async function requestQuotes(owner: OwnerContext, input: VendorRequestInput): Promise<void> {
  const rules = await getBookingRules(owner);
  const emails = await withTransaction(async () => {
    let booking = await loadCase(owner, input.bookingId);
    if (OVER.has(booking.status) || booking.status === "ENQUIRY_SUBMITTED") throw new AppError("ILLEGAL_TRANSITION");
    const found = await scoped(Vendor, owner).find({ _id: { $in: input.vendorIds }, status: "approved" });
    const vendors = [...new Set(input.vendorIds)].flatMap((id) => found.find((v) => v._id.toHexString() === id) ?? []);
    if (vendors.length !== new Set(input.vendorIds).size) throw new AppError("VALIDATION", { fieldErrors: { vendorIds: "assignment.errors.notApproved" } });
    const before = (await scoped(VendorAssignment, owner).find({ bookingId: booking._id, vendorId: { $in: input.vendorIds } })) as VendorAssignmentDoc[];
    if (before.some((w) => isOpenAssignment(w.status) && w.serviceKeys.some((k) => input.serviceKeys.includes(k)))) {
      throw new AppError("VALIDATION", { fieldErrors: { vendorIds: "assignment.errors.alreadyAsked" } });
    }
    const now = new Date();
    const queued: Types.ObjectId[] = [];
    for (const vendor of vendors) {
      const [work] = await VendorAssignment.create([
        {
          businessId: owner.businessId,
          createdBy: owner.userId,
          bookingId: booking._id,
          vendorId: vendor._id,
          serviceKeys: input.serviceKeys,
          eventDate: booking.eventDate ?? null,
          message: cleanText(input.message, { multiline: true, maxLength: 2000 }),
          requestedAt: now,
          allowCustomerPhone: rules.vendorPhoneShareDefault,
        },
      ]);
      if (!work) throw new Error("assignment was not created");
      queued.push(...(await tellVendor(owner, booking, work, "newAssignment", (locale) => serviceNames(input.serviceKeys, locale))));
    }
    if (booking.status === "UNDER_REVIEW") {
      booking = await moveCase(owner, booking, "VENDOR_QUOTE_REQUESTED", { actor: { role: "owner", userId: owner.userId }, note: vendors.map((v) => v.businessName).join(", ") });
    } else {
      // Two taps at the same moment both touch the booking, so the second one sees what the first did.
      await changeCase(owner, booking, {});
    }
    return queued;
  });
  await sendQueuedEmails(owner, emails);
}

async function serviceNames(keys: readonly string[], locale: Locale): Promise<{ services: string }> {
  const t = await getTranslator(locale, "auth");
  return { services: SERVICE_KEYS.filter((k) => keys.includes(k)).map((k) => t(`services.${k}`)).join(", ") };
}

/** Approve a price (the cost is frozen, WF-08), ask for another one, or decline it. */
export async function decideQuote(owner: OwnerContext, input: QuoteDecision): Promise<void> {
  const emails = await withTransaction(async () => {
    const work = await loadWork(owner, input.id, input.version);
    const booking = await loadCase(owner, work.bookingId);
    const quote = work.quotes.at(-1);
    if (work.status !== "quote_submitted" || !quote) throw new AppError("ILLEGAL_TRANSITION");
    const last = `quotes.${work.quotes.length - 1}`;
    if (input.decision === "approve") {
      if (quote.amountPaise !== input.expectedPaise) throw conflict();
      if (quote.status !== "submitted") throw new AppError("ILLEGAL_TRANSITION", { messageKey: "assignment.errors.waitForNew" });
      const agreed = await moveWork(owner, work, "quote_approved", "owner", {
        set: { agreedCostPaise: quote.amountPaise, [`${last}.status`]: "approved" },
      });
      await audit(owner, "assignment.priceApproved", agreed, { amountPaise: quote.amountPaise });
      const told = await tellVendor(owner, booking, work, "quoteApproved", () => ({ amount: formatINR(quote.amountPaise!) }));
      return [...told, ...(await settleVendors(owner, booking)).emails];
    }
    const note = cleanText(input.note, { multiline: true, maxLength: 500 });
    if (input.decision === "revise") {
      if (quote.status !== "submitted") throw new AppError("ILLEGAL_TRANSITION", { messageKey: "assignment.errors.waitForNew" });
      await updateVersioned<VendorAssignmentDoc>(VendorAssignment, owner, work._id, work.version, {
        $set: { [`${last}.status`]: "revision_requested", [`${last}.ownerNote`]: note },
      });
      return tellVendor(owner, booking, work, "priceRevisionAsked", () => ({ note }));
    }
    await moveWork(owner, work, "quote_declined", "owner", { reason: note, set: { [`${last}.status`]: "declined", [`${last}.ownerNote`]: note } });
    return tellVendor(owner, booking, work, "quoteDeclined", () => ({ reason: note }));
  });
  await sendQueuedEmails(owner, emails);
}

export async function cancelAssignment(owner: OwnerContext, input: { id: string; version: number; reason: string }): Promise<void> {
  const emails = await withTransaction(async () => {
    const work = await loadWork(owner, input.id, input.version);
    const booking = await loadCase(owner, work.bookingId);
    const reason = cleanText(input.reason, { multiline: true, maxLength: 500 });
    await audit(owner, "assignment.cancelled", work, { status: work.status, reason });
    return cancelWork(owner, booking, work, reason);
  });
  await sendQueuedEmails(owner, emails);
}

/** VEN-08: the customer's number appears for this vendor only while this is on and the booking stands. */
export async function sharePhone(owner: OwnerContext, input: { id: string; version: number; allow: boolean }): Promise<void> {
  await withTransaction(async () => {
    const work = await updateVersioned<VendorAssignmentDoc>(VendorAssignment, owner, input.id, input.version, { $set: { allowCustomerPhone: input.allow } });
    await audit(owner, input.allow ? "assignment.phoneShared" : "assignment.phoneHidden", work, {});
  });
}

export async function approveCompletion(owner: OwnerContext, input: { id: string; version: number }): Promise<void> {
  const work = await loadWork(owner, input.id, input.version);
  if (work.status !== "completed" || work.completionApprovedAt) throw new AppError("ILLEGAL_TRANSITION");
  await updateVersioned<VendorAssignmentDoc>(VendorAssignment, owner, work._id, work.version, { $set: { completionApprovedAt: new Date() } });
}

async function audit(owner: OwnerContext, action: string, work: VendorAssignmentDoc, after: Record<string, unknown>): Promise<void> {
  await recordAudit(owner, {
    actorUserId: owner.userId,
    actorRole: "owner",
    category: "status",
    action,
    entity: "assignment",
    entityId: work._id.toHexString(),
    after: { booking: work.bookingId.toHexString(), vendor: work.vendorId.toHexString(), ...after },
  });
}

// --- The vendor, or the owner for a vendor who has no account and answers by phone ---

export interface Work {
  /** set for the vendor themselves: their own work only */
  self: VendorSelf | null;
  ctx: OwnerContext;
}
export const asVendor = (self: VendorSelf): Work => ({ self, ctx: self });
export const forVendor = (owner: OwnerContext): Work => ({ self: null, ctx: owner });

async function openWork({ self, ctx }: Work, id: string, version?: number) {
  const work = await loadWork(ctx, id, version);
  if (self && !work.vendorId.equals(self.vendorId)) throw notFound(); // someone else's work does not exist (SEC-02)
  const [booking, vendor] = await Promise.all([loadCase(ctx, work.bookingId), scoped(Vendor, ctx, { includeArchived: true }).findById(work.vendorId)]);
  if (!vendor) throw notFound();
  if (!self && vendor.userId) throw new AppError("FORBIDDEN"); // they answer themselves
  return { work, booking, vendor };
}

/** VEN-07: yes, or no with a reason. */
export async function answerRequest(who: Work, input: RequestAnswer): Promise<void> {
  const emails = await withTransaction(async () => {
    const { work, booking, vendor } = await openWork(who, input.id, input.version);
    const respondedAt = new Date();
    if (input.accept) {
      await moveWork(who.ctx, work, "accepted", "vendor", { set: { respondedAt } });
      return who.self ? tellOwnerOf(who.ctx, booking, vendor, "accepted the request, their price follows") : [];
    }
    const reason = cleanText(input.reason, { multiline: true, maxLength: 500 });
    await moveWork(who.ctx, work, "rejected", "vendor", { reason, set: { respondedAt, rejectReason: reason } });
    // When nobody is left to answer, the owner is not kept waiting for a price that will not come.
    return who.self ? tellOwnerOf(who.ctx, booking, vendor, `cannot do it (${reason})`) : [];
  });
  await sendQueuedEmails(who.ctx, emails);
}

/** A first price, or a new one while the owner has not approved the last. Older ones stay readable (D-019). */
export async function submitQuote(who: Work, input: QuoteForm): Promise<void> {
  const emails = await withTransaction(async () => {
    const { work, booking, vendor } = await openWork(who, input.id, input.version);
    if (OVER.has(booking.status)) throw new AppError("ILLEGAL_TRANSITION");
    if (input.validUntil && input.validUntil < toLocalDate()) throw new AppError("VALIDATION", { fieldErrors: { validUntil: "validation.date" } });
    const again = work.status === "quote_submitted";
    if (!again) moveAssignment({ from: work.status, to: "quote_submitted", actor: "vendor" });
    const breakdown = input.rows.map((r) => ({ label: cleanText(r.label, { maxLength: 120 }), amountPaise: r.amountPaise }));
    const amountPaise = sum(breakdown.map((r) => r.amountPaise));
    const updated = await updateVersioned<VendorAssignmentDoc>(VendorAssignment, who.ctx, work._id, work.version, {
      $set: { status: "quote_submitted" },
      $push: {
        quotes: {
          rev: work.quotes.length + 1,
          amountPaise,
          breakdown,
          notes: cleanText(input.notes, { multiline: true, maxLength: 1000 }),
          validUntil: input.validUntil || null,
          submittedAt: new Date(),
          status: "submitted",
        },
      },
    });
    if (booking.status === "VENDOR_QUOTE_REQUESTED") {
      await moveCase(who.ctx, booking, "VENDOR_QUOTE_RECEIVED", { actor: { role: "vendor", userId: who.ctx.userId }, note: vendor.businessName });
    }
    return who.self ? tellOwnerOf(who.ctx, booking, vendor, `${updated.quotes.length > 1 ? "sent a new price" : "sent a price"} of ${formatINR(amountPaise)}`) : [];
  });
  await sendQueuedEmails(who.ctx, emails);
}

/** VEN-09: the job moves on. The first vendor who starts also moves the booking. */
export async function moveOwnWork(self: VendorSelf, input: { id: string; version: number; to: "preparing" | "in_progress" | "completed" }): Promise<void> {
  const emails = await withTransaction(async () => {
    const { work, booking, vendor } = await openWork(asVendor(self), input.id, input.version);
    const now = new Date();
    await moveWork(self, work, input.to, "vendor", input.to === "completed" ? { set: { completedAt: now } } : {});
    const actor: CaseActor = { role: "vendor", userId: self.userId };
    let current = booking;
    if (input.to !== "completed" && current.status === "VENDOR_ASSIGNED") current = await moveCase(self, current, "PREPARATION", { actor, note: vendor.businessName, at: now });
    if (input.to === "in_progress" && current.status === "PREPARATION") current = await moveCase(self, current, "IN_PROGRESS", { actor, note: vendor.businessName, at: now });
    if (input.to === "preparing") return tellOwner(self, booking, "progressReported", { business: vendor.businessName, update: "has started to prepare" });
    const step = input.to === "completed" ? "event_completed" : "vendor_arrived";
    await TrackerUpdate.create([
      { businessId: self.businessId, createdBy: self.userId, bookingId: booking._id, assignmentId: work._id, step, actorUserId: self.userId, actorRole: "vendor", at: now },
    ]);
    const told = await tellOwner(self, booking, "progressReported", { business: vendor.businessName, update: TRACKER_STEP_LABELS[step] });
    // The end of one vendor's work is not the end of the customer's event, so only the arrival is news for them.
    return step === "vendor_arrived" ? [...told, ...(await tellProgress(self, booking, step))] : told;
  });
  await sendQueuedEmails(self, emails);
}

export async function tellProgress(ctx: BusinessContext, booking: BookingDoc, step: string): Promise<Types.ObjectId[]> {
  const [en, bn] = await Promise.all([getTranslator("en", "booking"), getTranslator("bn", "booking")]);
  return tellCustomer(ctx, booking, "eventProgress", (locale) => ({ update: (locale === "bn" ? bn : en)(`steps.${step}`) }), "/tracker");
}

/** A step or a note while the work is running, with a photo if there is one. */
export async function reportProgress(self: VendorSelf, input: ProgressForm): Promise<void> {
  const files = { ...self, ownerKind: "vendor" as const, ownerId: self.vendorId };
  const { work: seen } = await openWork(asVendor(self), input.id);
  if (!REPORTABLE.has(seen.status) || !stepsFor(seen.serviceKeys).includes(input.step)) throw new AppError("ILLEGAL_TRANSITION");
  const note = cleanText(input.note, { multiline: true, maxLength: 500 });
  if (input.step === "progress_note" && !note && !input.photoAssetId) throw new AppError("VALIDATION", { fieldErrors: { note: "validation.required" } });
  if (input.photoAssetId && (await TrackerUpdate.countDocuments({ assignmentId: seen._id, photoAssetId: { $ne: null }, correctsId: null })) >= MAX_WORK_PHOTOS) {
    throw new AppError("QUOTA_EXCEEDED", { messageKey: "assignment.photosFull" });
  }
  const asset = input.photoAssetId ? await finishUpload(files, new Types.ObjectId(input.photoAssetId), "tracker_photo") : null;
  let emails: Types.ObjectId[];
  try {
    emails = await withTransaction(async () => {
      const { work, booking, vendor } = await openWork(asVendor(self), input.id);
      if (!REPORTABLE.has(work.status) || OVER.has(booking.status)) throw new AppError("ILLEGAL_TRANSITION");
      let { step } = input;
      // A step the owner has taken back can be reported again.
      const before = step === "progress_note" ? undefined : standing((await scoped(TrackerUpdate, self).find({ assignmentId: work._id })) as TrackerUpdateDoc[]).find((r) => r.step === step);
      if (before) {
        // The same step twice is one step; a new photo or other words are kept as a note.
        if (!asset && (!note || note === before.note)) return [];
        step = "progress_note";
      }
      await TrackerUpdate.create([
        {
          businessId: self.businessId,
          createdBy: self.userId,
          bookingId: booking._id,
          assignmentId: work._id,
          step,
          note,
          photoAssetId: asset?._id ?? null,
          actorUserId: self.userId,
          actorRole: "vendor",
          at: new Date(),
        },
      ]);
      const update = step === "progress_note" ? note || "a new photo" : TRACKER_STEP_LABELS[step];
      const told = await tellOwner(self, booking, "progressReported", { business: vendor.businessName, update });
      return step === "progress_note" ? told : [...told, ...(await tellProgress(self, booking, step))];
    });
  } catch (error) {
    if (asset) await removeAsset(files, asset._id);
    throw error;
  }
  await sendQueuedEmails(self, emails);
}
