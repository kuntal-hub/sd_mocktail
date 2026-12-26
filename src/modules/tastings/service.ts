import { Types } from "mongoose";
import { addDays, formatDate, formatTime, type LocalDate, toLocalDate } from "@/core/dates";
import { AppError, conflict, notFound } from "@/core/errors";
import { isCancelled } from "@/core/finance";
import type { NotificationParams, NotificationType } from "@/core/notifications";
import { answerToTasting, MAX_OPEN_TASTINGS, mayMoveTasting, type TastingStatus } from "@/core/tastings";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { updateVersioned } from "@/lib/db/versioned";
import type { Locale } from "@/lib/i18n/routing";
import { cleanText } from "@/lib/sanitize";
import { loadCase } from "@/modules/bookings/service";
import { findCustomerUser, findPersonName } from "@/modules/customers/queries";
import { listPublicDishes } from "@/modules/food/queries";
import { notify, remindOnce, sendQueuedEmails } from "@/modules/notifications/service";
import { writePayment } from "@/modules/payments/service";
import { recordAudit, runIdempotent } from "@/modules/system/service";
import { addTastingFee } from "./charge";
import { TastingRequest, type TastingDoc } from "./model";
import { findKitchens, getTastingTerms } from "./queries";
import type { TastingAnswer, TastingInput, TastingPaid } from "./schema";

type Owner = BusinessContext & { userId: Types.ObjectId };
type Me = Owner & { customerId: Types.ObjectId };
type Ref = { id: string; version: number };

const OPEN: TastingStatus[] = ["requested", "proposed", "approved"];
const wrong = (field: string, messageKey: string) => new AppError("VALIDATION", { fieldErrors: { [field]: messageKey } });
const mustBeAhead = (date: LocalDate) => {
  if (date <= toLocalDate()) throw wrong("date", "tasting.errors.date");
};

/** Loads a tasting for a step; the customer only reaches their own. */
async function load(ctx: BusinessContext, { id, version }: Ref, customerId?: Types.ObjectId): Promise<TastingDoc> {
  const row = (await scoped(TastingRequest, ctx).findOne({ _id: id, ...(customerId ? { customerId } : {}) })) as TastingDoc | null;
  if (!row) throw notFound();
  if (row.version !== version) throw conflict();
  return row;
}

function check(row: TastingDoc, to: TastingStatus, by: "owner" | "customer"): void {
  // Money was taken for it: the owner makes that payment void first, so nothing is lost quietly.
  const ends = to === "declined" || to === "cancelled";
  if (!mayMoveTasting(row.status, to, by) || (ends && row.paymentId)) throw new AppError("ILLEGAL_TRANSITION");
}

const when = (slot: { date: string; time: string }) => (locale: Locale): NotificationParams => ({ date: formatDate(slot.date, locale, "long"), time: formatTime(slot.time, locale) });

async function tellThem(ctx: BusinessContext, row: TastingDoc, type: NotificationType, slot: { date: string; time: string }, extra: NotificationParams = {}): Promise<Types.ObjectId[]> {
  const userId = await findCustomerUser(ctx, row.customerId);
  return userId ? notify(ctx, type, { to: userId, params: (locale) => ({ ...when(slot)(locale), ...extra }), link: "/account/tastings" }) : [];
}

async function tellUs(ctx: BusinessContext, row: TastingDoc, type: NotificationType, slot: { date: string; time: string }): Promise<Types.ObjectId[]> {
  const name = await findPersonName(ctx, row.customerId);
  return notify(ctx, type, { to: "owner", params: (locale) => ({ ...when(slot)(locale), name }), link: "/admin/bookings/tastings" });
}

const auditOf = (owner: Owner, action: string, id: Types.ObjectId, after: Record<string, unknown>) =>
  recordAudit(owner, { actorUserId: owner.userId, actorRole: "owner", category: "status", action, entity: "tasting", entityId: id.toHexString(), after });

/** Runs a step and sends its emails once it is saved. */
async function step(ctx: BusinessContext, work: () => Promise<Types.ObjectId[]>): Promise<void> {
  await sendQueuedEmails(ctx, await withTransaction(work));
}

/** When a customer's personal details are removed (SEC-12): what they asked for goes, the payment stays. */
export async function forgetTastings(ctx: BusinessContext, customerId: Types.ObjectId): Promise<void> {
  await TastingRequest.updateMany({ businessId: ctx.businessId, customerId }, { $set: { note: null, decisionNote: null }, $inc: { version: 1 } });
  await TastingRequest.updateMany({ businessId: ctx.businessId, customerId, status: { $in: OPEN } }, { $set: { status: "cancelled", proposed: null } });
}

// --- The customer ---

/** A wish for a day, not a promise: the owner answers (TST-01). */
export async function requestTasting(me: Me, key: string, input: TastingInput): Promise<void> {
  mustBeAhead(input.date);
  const [kitchens, food, terms] = await Promise.all([findKitchens(me), listPublicDishes(me), getTastingTerms(me)]);
  if (input.vendorId && !kitchens.some((k) => k.id === input.vendorId)) throw wrong("vendorId", "validation.required");
  const dishes = [...new Set(input.menuItemIds)];
  if (dishes.some((id) => !food.dishes.some((d) => d.id === id))) throw wrong("menuItemIds", "tasting.errors.dishGone");
  const emails: Types.ObjectId[] = [];
  await withTransaction(async () => {
    emails.length = 0;
    return runIdempotent(me, { scope: "tasting", key, userId: me.userId }, async () => {
      if (input.bookingId) {
        const booking = await loadCase(me, input.bookingId, { customerId: me.customerId });
        if (isCancelled(booking.status) || booking.status === "COMPLETED") throw wrong("bookingId", "validation.required");
      }
      const open = await scoped(TastingRequest, me).countDocuments({ customerId: me.customerId, status: { $in: OPEN } });
      if (open >= MAX_OPEN_TASTINGS) throw new AppError("VALIDATION", { messageKey: "tasting.errors.tooMany" });
      const [row] = await TastingRequest.create([
        {
          businessId: me.businessId,
          createdBy: me.userId,
          customerId: me.customerId,
          bookingId: input.bookingId ? new Types.ObjectId(input.bookingId) : null,
          vendorId: input.vendorId ? new Types.ObjectId(input.vendorId) : null,
          date: input.date,
          time: input.time,
          participants: input.participants,
          menuItemIds: dishes.map((id) => new Types.ObjectId(id)),
          note: cleanText(input.note, { multiline: true, maxLength: 500 }) || null,
          // While no charge is set, both stay empty.
          ...(terms.chargePaise === null ? {} : { chargePaise: terms.chargePaise, agreedChargePaise: terms.chargePaise }),
          deducted: terms.deducted,
        },
      ]);
      if (!row) throw new Error("tasting was not created");
      emails.push(...(await tellUs(me, row.toObject() as TastingDoc, "tastingRequested", input)));
      return row._id.toHexString();
    });
  });
  await sendQueuedEmails(me, emails);
}

/** Yes to the time and the charge we proposed. */
export async function acceptTasting(me: Me, ref: Ref): Promise<void> {
  await step(me, async () => {
    const row = await load(me, ref, me.customerId);
    check(row, "approved", "customer");
    const slot = row.proposed ?? { date: row.date, time: row.time };
    mustBeAhead(addDays(slot.date, 1)); // a time that has passed cannot be agreed any more
    await updateVersioned(TastingRequest, me, row._id, row.version, { $set: { status: "approved", ...slot, proposed: null, agreedChargePaise: row.chargePaise } });
    return tellUs(me, row, "tastingAccepted", slot);
  });
}

export async function askAnotherTime(me: Me, input: Ref & { date: string; time: string }): Promise<void> {
  mustBeAhead(input.date);
  await step(me, async () => {
    const row = await load(me, input, me.customerId);
    check(row, "requested", "customer");
    const agreed = { date: input.date, time: input.time };
    await updateVersioned(TastingRequest, me, row._id, row.version, { $set: { status: "requested", ...agreed, proposed: null } });
    return tellUs(me, row, "tastingRequested", agreed);
  });
}

export async function cancelTasting(me: Me, ref: Ref): Promise<void> {
  await step(me, async () => {
    const row = await load(me, ref, me.customerId);
    check(row, "cancelled", "customer");
    await updateVersioned(TastingRequest, me, row._id, row.version, { $set: { status: "cancelled", proposed: null } });
    return tellUs(me, row, "tastingCancelled", row);
  });
}

// --- The owner (TST-02) ---

/** One answer: a yes when the customer asked for exactly this, otherwise a proposal they still have to accept. */
export async function answerTasting(owner: Owner, input: TastingAnswer): Promise<"approved" | "proposed"> {
  mustBeAhead(addDays(input.date, 1)); // today is possible when both agreed on the phone
  let outcome: "approved" | "proposed" = "proposed";
  await step(owner, async () => {
    const row = await load(owner, input);
    if (row.paymentId && input.charge !== row.chargePaise) throw wrong("charge", "tasting.errors.paid");
    const slot = { date: input.date, time: input.time };
    outcome = answerToTasting({ date: row.date, time: row.time, chargePaise: row.agreedChargePaise ?? null }, { ...slot, chargePaise: input.charge });
    check(row, outcome, "owner");
    const note = cleanText(input.note, { multiline: true, maxLength: 500 }) || null;
    await updateVersioned(TastingRequest, owner, row._id, row.version, {
      $set: {
        status: outcome,
        chargePaise: input.charge,
        decisionNote: note,
        ...(outcome === "approved" ? { proposed: null, agreedChargePaise: input.charge } : { proposed: slot }),
      },
    });
    await auditOf(owner, `tasting.${outcome}`, row._id, { ...slot, chargePaise: input.charge });
    return tellThem(owner, row, outcome === "approved" ? "tastingApproved" : "tastingProposed", slot);
  });
  return outcome;
}

export async function declineTasting(owner: Owner, input: Ref & { reason: string }): Promise<void> {
  const reason = cleanText(input.reason, { multiline: true, maxLength: 500 });
  await step(owner, async () => {
    const row = await load(owner, input);
    check(row, "declined", "owner");
    await updateVersioned(TastingRequest, owner, row._id, row.version, { $set: { status: "declined", proposed: null, decisionNote: reason } });
    await auditOf(owner, "tasting.declined", row._id, { reason });
    return tellThem(owner, row, "tastingDeclined", row, { reason });
  });
}

/** They came and tasted. Not before the day itself. */
export async function completeTasting(owner: Owner, ref: Ref): Promise<void> {
  await withTransaction(async () => {
    const row = await load(owner, ref);
    check(row, "completed", "owner");
    if (row.date > toLocalDate()) throw new AppError("ILLEGAL_TRANSITION");
    await updateVersioned(TastingRequest, owner, row._id, row.version, { $set: { status: "completed" } });
    await auditOf(owner, "tasting.completed", row._id, {});
  });
}

/**
 * The charge has arrived (TST-04, D-037). It is a payment of the booking either way. When it counts
 * towards the final bill, that is all; when it does not, the same amount joins the price as a fee, so
 * what is left to pay for the event stays as it was.
 */
export async function recordTastingCharge(owner: Owner, key: string, input: TastingPaid): Promise<void> {
  if (input.paidOn > toLocalDate()) throw wrong("paidOn", "money.errors.futureDate");
  const emails: Types.ObjectId[] = [];
  await withTransaction(async () => {
    emails.length = 0;
    return runIdempotent(owner, { scope: "tastingCharge", key, userId: owner.userId }, async () => {
      const row = await load(owner, input);
      if ((row.status !== "approved" && row.status !== "completed") || row.paymentId) throw new AppError("ILLEGAL_TRANSITION");
      if (input.amount !== row.chargePaise) throw wrong("amount", "tasting.errors.otherAmount");
      let booking = await loadCase(owner, input.bookingId, { customerId: row.customerId });
      if (isCancelled(booking.status)) throw wrong("bookingId", "validation.required");
      if (!row.deducted) booking = await addTastingFee(owner, booking, row._id, input.amount);
      const payment = await writePayment(owner, booking, { ...input, kind: "tasting", notes: "", overpaymentOk: true });
      await updateVersioned(TastingRequest, owner, row._id, row.version, { $set: { paymentId: payment.id, bookingId: booking._id } });
      emails.push(...payment.emails);
      return payment.id.toHexString();
    });
  });
  await sendQueuedEmails(owner, emails);
}

// --- The daily job (TST-03, NTF-C10) ---

/** The day before, or on the day itself when a run was missed. A new time brings a new reminder. */
export async function remindTastings(ctx: BusinessContext, today: LocalDate): Promise<number> {
  const rows = (await scoped(TastingRequest, ctx).find({ status: "approved", date: { $gte: today, $lte: addDays(today, 1) } })) as TastingDoc[];
  let sent = 0;
  for (const row of rows) {
    if (await remindOnce(ctx, `tasting:${row._id.toHexString()}:${row.date}:${row.time}`, () => tellThem(ctx, row, "tastingReminder", row))) sent += 1;
  }
  return sent;
}