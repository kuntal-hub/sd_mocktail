import type { Types } from "mongoose";
import { addDays, formatDate, toLocalDate } from "@/core/dates";
import { AppError, conflict, notFound } from "@/core/errors";
import { formatINR } from "@/core/money";
import type { ShareDays } from "@/core/share";
import type { BookingStatus } from "@/core/workflow";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { updateVersioned } from "@/lib/db/versioned";
import { getEnv } from "@/lib/env";
import type { Locale } from "@/lib/i18n/routing";
import { enforceRateLimit } from "@/lib/rate-limit";
import { cleanText } from "@/lib/sanitize";
import { type BookingDoc, ChangeRequest, type ChangeRequestDoc } from "@/modules/bookings/model";
import { tastingToKeep } from "@/modules/bookings/tasting-kept";
import { caseNumber, tellCustomer, tellOwner } from "@/modules/bookings/notices";
import { type CaseActor, changeCase, loadCase, moveCase, type OwnerContext, recordAcceptedPrice } from "@/modules/bookings/service";
import { getBookingRules } from "@/modules/business/queries";
import { getRequestedPlan } from "@/modules/enquiries/queries";
import { findPersonName } from "@/modules/customers/queries";
import { sendQueuedEmails } from "@/modules/notifications/service";
import { createShareLink, forgetShareLinks } from "@/modules/shares/service";
import { issueNumber, recordAudit } from "@/modules/system/service";
import { buildDocument, calculate } from "./calculate";
import { AGREED, type RevisionKind, statusToday, waitsForAnswer } from "./document";
import { Quotation, type QuotationDoc, QuotationRevision, type QuotationRevisionDoc } from "./model";
import { findQuotedPackage, packageSet } from "./packages";
import type { QuotationAnswer, QuoteInput } from "./schema";

/** Before a price is accepted. */
const QUOTING: ReadonlySet<BookingStatus> = new Set([
  "UNDER_REVIEW",
  "VENDOR_QUOTE_REQUESTED",
  "VENDOR_QUOTE_RECEIVED",
  "QUOTATION_PREPARED",
  "QUOTATION_SENT",
  "NEGOTIATION",
]);
const PREPARES: ReadonlySet<BookingStatus> = new Set(["UNDER_REVIEW", "VENDOR_QUOTE_REQUESTED", "VENDOR_QUOTE_RECEIVED", "NEGOTIATION"]);

const byOwner = (owner: OwnerContext): CaseActor => ({ role: "owner", userId: owner.userId });

/**
 * What a new quotation begins with: what the customer chose in a builder, with the package they changed if
 * there is one, or else what is known from the enquiry. A package the owner picks replaces all of it.
 */
async function startingInput(owner: BusinessContext, booking: BookingDoc, packageId: string): Promise<QuoteInput> {
  const [rules, pkg, asked] = await Promise.all([
    getBookingRules(owner),
    packageId ? findQuotedPackage(owner, packageId) : null,
    getRequestedPlan(owner, booking.enquiryId),
  ]);
  if (packageId && !pkg) throw notFound();
  return {
    packageId: packageId || (asked?.package?.packageId ?? ""),
    guests: booking.guestCount ?? 1,
    cateringType: asked?.choices.cateringType ?? "",
    menu: asked?.choices.menu.map(({ key, rule, dishIds }) => ({ key, rule, dishIds: [...dishIds] })) ?? [],
    components: asked?.choices.components.map(({ key, qty }) => ({ key, qty })) ?? [],
    services:
      asked?.choices.services.map(({ serviceId, ruleId, qty }) => ({ serviceId, ruleId, qty })) ??
      booking.services.flatMap((s) => (s.serviceId ? [{ serviceId: s.serviceId.toHexString(), ruleId: "" as const, qty: null }] : [])),
    ...(pkg && packageSet(pkg.price)),
    zoneId: booking.zoneId?.toHexString() ?? "",
    overrides: [],
    lines: [],
    discount: null,
    noAutomaticDiscount: false,
    costs: [],
    advance: { kind: "percent", bp: rules.defaultAdvancePercentBp },
    validDays: rules.quotationValidityDays,
    termsEn: rules.quotationTerms.en,
    termsBn: rules.quotationTerms.bn,
    message: "",
  };
}

async function newestSent(ctx: BusinessContext, quotationId: Types.ObjectId): Promise<QuotationRevisionDoc | null> {
  return QuotationRevision.findOne({ businessId: ctx.businessId, quotationId, status: { $nin: ["draft", "discarded"] } })
    .sort({ revisionNo: -1 })
    .lean<QuotationRevisionDoc>();
}

/** Adds the next revision as a draft. Call inside a transaction, once it is known that there is no draft. */
async function addDraft(
  owner: OwnerContext,
  booking: BookingDoc,
  { input, changeRequest, packageId = "" }: { input: QuoteInput | null; changeRequest: ChangeRequestDoc | null; packageId?: string },
): Promise<Types.ObjectId> {
  let quotation = (await scoped(Quotation, owner).findOne({ bookingId: booking._id })) as QuotationDoc | null;
  if (!quotation) {
    const { number } = await issueNumber(owner, "QT");
    const [created] = await Quotation.create([
      { businessId: owner.businessId, createdBy: owner.userId, bookingId: booking._id, customerId: booking.customerId, quotationNumber: number },
    ]);
    if (!created) throw new Error("quotation was not created");
    quotation = created.toObject() as QuotationDoc;
  }
  const last = await newestSent(owner, quotation._id);
  const kind: RevisionKind = booking.currentSnapshotId
    ? "change_order"
    : !last
      ? "initial"
      : statusToday(last, toLocalDate()) === "expired"
        ? "renewal"
        : "revision";
  const revisionNo = quotation.lastRevisionNo + 1;
  const start = input ?? (packageId ? null : last?.input) ?? (await startingInput(owner, booking, packageId));
  // A new offer for a wish that is still open answers the same wish, so accepting it closes the wish too.
  const same = !changeRequest && last?.changeRequestId ? await scoped(ChangeRequest, owner).findOne({ _id: last.changeRequestId, status: { $in: ["open", "quoted"] } }) : null;
  await updateVersioned<QuotationDoc>(Quotation, owner, quotation._id, quotation.version, { $set: { lastRevisionNo: revisionNo } });
  const [row] = await QuotationRevision.create([
    {
      businessId: owner.businessId,
      createdBy: owner.userId,
      quotationId: quotation._id,
      bookingId: booking._id,
      customerId: booking.customerId,
      revisionNo,
      displayNumber: revisionNo === 1 ? quotation.quotationNumber : `${quotation.quotationNumber}-R${revisionNo}`,
      kind,
      locale: booking.locale,
      // The advance that was already asked for stays, unless the owner changes it.
      input:
        kind === "change_order" && !input
          ? { ...start, guests: changeRequest?.guests ?? start.guests, message: "", advance: { kind: "fixed", paise: booking.advanceRequiredPaise ?? 0 } }
          : start,
      changeRequestId: changeRequest?._id ?? same?._id ?? null,
    },
  ]);
  if (!row) throw new Error("revision was not created");
  return row._id;
}

/** Starts the next revision, or returns the draft that is already there (also for a double tap). */
export async function startDraft(owner: OwnerContext, input: { bookingId: string; changeRequestId: string; packageId?: string }): Promise<string> {
  return withTransaction(async () => {
    let booking = await loadCase(owner, input.bookingId);
    const request = input.changeRequestId
      ? ((await scoped(ChangeRequest, owner).findOne({ _id: input.changeRequestId, bookingId: booking._id })) as ChangeRequestDoc | null)
      : null;
    if (input.changeRequestId && !request) throw notFound();
    const draft = (await scoped(QuotationRevision, owner).findOne({ bookingId: booking._id, status: "draft" })) as QuotationRevisionDoc | null;
    if (draft) {
      if (input.packageId && draft.input.packageId !== input.packageId) throw new AppError("ILLEGAL_TRANSITION", { messageKey: "quotationOwner.errors.draftExists" });
      // A draft that was started without a wish becomes the answer to it, so the wish is closed on sending.
      if (request && !draft.changeRequestId) {
        await updateVersioned<QuotationRevisionDoc>(QuotationRevision, owner, draft._id, draft.version, {
          $set: { changeRequestId: request._id, ...(request.guests ? { "input.guests": request.guests } : {}) },
        });
      }
      return draft._id.toHexString();
    }
    if (booking.status === "ENQUIRY_SUBMITTED") booking = await moveCase(owner, booking, "UNDER_REVIEW", { actor: byOwner(owner), set: { ownerUnread: false } });
    if (!QUOTING.has(booking.status) && !AGREED.has(booking.status)) throw new AppError("ILLEGAL_TRANSITION");
    return (await addDraft(owner, booking, { input: null, changeRequest: request, packageId: input.packageId })).toHexString();
  });
}

/** QT-01 "duplicate": the same content as a draft for another booking, with that booking's own guests and place. */
export async function copyToBooking(owner: OwnerContext, input: { revisionId: string; bookingId: string }): Promise<string> {
  return withTransaction(async () => {
    const source = (await scoped(QuotationRevision, owner).findById(input.revisionId)) as QuotationRevisionDoc | null;
    if (!source) throw notFound();
    const booking = await loadCase(owner, input.bookingId);
    if (!QUOTING.has(booking.status) && booking.status !== "ENQUIRY_SUBMITTED") throw new AppError("ILLEGAL_TRANSITION", { messageKey: "quotationOwner.errors.copyClosed" });
    if (await scoped(QuotationRevision, owner).exists({ bookingId: booking._id, status: "draft" })) {
      throw new AppError("ILLEGAL_TRANSITION", { messageKey: "quotationOwner.errors.draftExists" });
    }
    const ready =
      booking.status === "ENQUIRY_SUBMITTED" ? await moveCase(owner, booking, "UNDER_REVIEW", { actor: byOwner(owner), set: { ownerUnread: false } }) : booking;
    const copy: QuoteInput = {
      ...source.input,
      guests: booking.guestCount ?? source.input.guests,
      zoneId: booking.zoneId?.toHexString() ?? "",
      message: "",
    };
    return (await addDraft(owner, ready, { input: copy, changeRequest: null })).toHexString();
  });
}

function tidy(input: QuoteInput): QuoteInput {
  return {
    ...input,
    overrides: input.overrides.map((o) => ({ ...o, note: cleanText(o.note, { maxLength: 300 }) })),
    lines: input.lines.map((l) => ({ ...l, nameEn: cleanText(l.nameEn), nameBn: cleanText(l.nameBn), note: cleanText(l.note, { maxLength: 300 }) })),
    termsEn: cleanText(input.termsEn, { multiline: true, maxLength: 5000 }),
    termsBn: cleanText(input.termsBn, { multiline: true, maxLength: 5000 }),
    message: cleanText(input.message, { multiline: true, maxLength: 1500 }),
  };
}

async function loadDraft(owner: OwnerContext, id: string, version: number): Promise<QuotationRevisionDoc> {
  const row = (await scoped(QuotationRevision, owner).findById(id)) as QuotationRevisionDoc | null;
  if (!row) throw notFound();
  // QT-03: what was sent is never edited; the next change is the next revision.
  if (row.status !== "draft") throw new AppError("ILLEGAL_TRANSITION", { messageKey: "quotationOwner.errors.alreadySent" });
  if (row.version !== version) throw conflict();
  return row;
}

/** Keeps the owner's choices. The first save with a price makes the booking "Quotation prepared". */
export async function saveDraft(owner: OwnerContext, input: { revisionId: string; version: number; input: QuoteInput }): Promise<void> {
  await withTransaction(async () => {
    const draft = await loadDraft(owner, input.revisionId, input.version);
    const booking = await loadCase(owner, draft.bookingId);
    const tidied = tidy(input.input);
    const { price } = await calculate(owner, booking, tidied);
    await updateVersioned<QuotationRevisionDoc>(QuotationRevision, owner, draft._id, draft.version, {
      $set: { input: tidied, totalPaise: price.totals?.totalPaise ?? null },
    });
    if (price.totals && PREPARES.has(booking.status)) await moveCase(owner, booking, "QUOTATION_PREPARED", { actor: byOwner(owner) });
  });
}

/** The draft is put away. Its number is not used again; the history shows the gap. */
export async function discardDraft(owner: OwnerContext, input: { revisionId: string; version: number }): Promise<void> {
  await withTransaction(async () => {
    const draft = await loadDraft(owner, input.revisionId, input.version);
    await updateVersioned<QuotationRevisionDoc>(QuotationRevision, owner, draft._id, draft.version, {
      $set: { status: "discarded", archivedAt: new Date() },
    });
  });
}

/**
 * Sends the draft (QT-05): prices it again with today's rates, freezes the document and the costs,
 * replaces an older open revision, moves the booking and tells the customer, all in one transaction.
 * If the price is no longer the one the owner saw, nothing is sent.
 */
export async function sendDraft(owner: OwnerContext, input: { revisionId: string; version: number; expectedTotalPaise: number }): Promise<void> {
  const emails = await withTransaction(async () => {
    const draft = await loadDraft(owner, input.revisionId, input.version);
    let booking = await loadCase(owner, draft.bookingId);
    if (!QUOTING.has(booking.status) && !AGREED.has(booking.status)) throw new AppError("ILLEGAL_TRANSITION");
    const today = toLocalDate();
    if (booking.eventDate && booking.eventDate < today) throw new AppError("VALIDATION", { messageKey: "quotationOwner.errors.eventPast" });
    const calc = await calculate(owner, booking, draft.input);
    if (!calc.price.ready || !calc.price.totals) throw new AppError("PRICE_MISSING");
    if (calc.price.totals.totalPaise !== input.expectedTotalPaise) throw new AppError("PRICE_CHANGED");

    const now = new Date();
    const lastDay = addDays(today, draft.input.validDays);
    const validUntil = booking.eventDate && booking.eventDate < lastDay ? booking.eventDate : lastDay;
    const document = await buildDocument(owner, booking, draft.input, calc);
    const replaced = await QuotationRevision.updateMany(
      { businessId: owner.businessId, quotationId: draft.quotationId, status: "sent" },
      { $set: { status: "superseded" }, $inc: { version: 1 } },
    );
    const earlier = replaced.modifiedCount > 0 || (await newestSent(owner, draft.quotationId)) !== null;
    await updateVersioned<QuotationRevisionDoc>(QuotationRevision, owner, draft._id, draft.version, {
      $set: {
        status: "sent",
        document,
        costs: calc.costs,
        totalPaise: document.totals.totalPaise,
        configVersion: calc.price.version,
        validUntil,
        sentAt: now,
      },
    });
    const current = { currentQuotationId: draft.quotationId, currentRevisionId: draft._id };
    if (PREPARES.has(booking.status)) booking = await moveCase(owner, booking, "QUOTATION_PREPARED", { actor: byOwner(owner), at: now });
    if (booking.status === "QUOTATION_PREPARED") {
      booking = await moveCase(owner, booking, "QUOTATION_SENT", { actor: byOwner(owner), set: current, note: draft.displayNumber, at: now });
    } else {
      booking = await changeCase(owner, booking, current);
    }
    if (draft.changeRequestId) {
      await ChangeRequest.updateOne(
        { _id: draft.changeRequestId, businessId: owner.businessId },
        { $set: { status: "quoted", quotationRevisionId: draft._id }, $inc: { version: 1 } },
      );
    }
    return tellCustomer(
      owner,
      booking,
      earlier ? "quotationRevised" : "quotationReady",
      (locale) => ({ number: draft.displayNumber, until: formatDate(validUntil, locale, "long") }),
      "/quotation",
    );
  });
  await sendQueuedEmails(owner, emails);
}

/** The person who answers: the customer, or the owner who writes down what the customer told them. */
export interface Answerer {
  userId: Types.ObjectId;
  /** set for the customer themselves; their own quotations only */
  customerId: Types.ObjectId | null;
}

/**
 * The customer's answer to a quotation (WF-03, WF-04, IMP-07). Accepting freezes the price of that
 * revision in a snapshot. A second tap on "accept" changes nothing.
 */
export async function answerQuotation(ctx: BusinessContext, who: Answerer, answer: QuotationAnswer): Promise<void> {
  const emails = await withTransaction(async () => {
    const revision = (await scoped(QuotationRevision, ctx).findOne({
      _id: answer.revisionId,
      ...(who.customerId ? { customerId: who.customerId } : {}),
    })) as QuotationRevisionDoc | null;
    if (!revision || revision.status === "draft") throw notFound();
    if (answer.action === "accept" && revision.status === "accepted") return [];
    const today = statusToday(revision, toLocalDate());
    const booking = await loadCase(ctx, revision.bookingId);
    const isChange = revision.kind === "change_order";
    const text = "text" in answer ? cleanText(answer.text, { multiline: true, maxLength: 1000 }) : "";
    const told = who.customerId === null;
    const actor: CaseActor = { role: "customer", userId: who.userId };
    const note = told ? `Told to the owner${text ? `: ${text}` : ""}` : text || undefined;

    if (answer.action === "renew" ? today !== "expired" : today !== "sent") {
      throw new AppError("ILLEGAL_TRANSITION", today === "expired" ? { messageKey: "workflow.errors.quotationExpired" } : {});
    }
    // Only the newest quotation can be answered, and only while the booking waits for it.
    if (!booking.currentRevisionId?.equals(revision._id) || !waitsForAnswer(revision, booking.status)) throw conflict();

    const status = { accept: "accepted", request_changes: "changes_requested", reject: "rejected", renew: "expired" } as const;
    const now = new Date();
    await updateVersioned<QuotationRevisionDoc>(QuotationRevision, ctx, revision._id, revision.version, {
      $set: { status: status[answer.action], respondedAt: now, response: { action: answer.action, text, toldToOwner: told } },
    });
    if (revision.changeRequestId && answer.action !== "renew") {
      const next = { accept: "accepted", request_changes: "open", reject: "declined" } as const;
      await ChangeRequest.updateOne(
        { _id: revision.changeRequestId, businessId: ctx.businessId },
        { $set: { status: next[answer.action] }, $inc: { version: 1 } },
      );
    }
    if (told) {
      await recordAudit(ctx, {
        actorUserId: who.userId,
        actorRole: "owner",
        category: "status",
        action: "quotation.answerWrittenDown",
        entity: "quotation",
        entityId: revision._id.toHexString(),
        changes: [{ field: "answer", from: null, to: answer.action }, ...(text ? [{ field: "words", from: null, to: text }] : [])],
      });
    }
    const name = await findPersonName(ctx, booking.customerId);
    const tell = (type: Parameters<typeof tellOwner>[2], extra: Record<string, string> = {}) =>
      told ? Promise.resolve([]) : tellOwner(ctx, booking, type, { number: revision.displayNumber, name, ...extra });

    switch (answer.action) {
      case "accept": {
        if (!revision.document) throw new Error("a sent quotation has no document");
        await recordAcceptedPrice(ctx, booking, {
          revisionId: revision._id,
          changeRequestId: revision.changeRequestId,
          document: revision.document,
          costs: revision.costs,
          configVersion: revision.configVersion ?? "",
          acceptedBy: who.userId,
          actor,
          note,
          at: now,
        });
        return tell("newBooking", { number: caseNumber(booking), amount: formatINR(revision.document.totals.totalPaise) });
      }
      case "request_changes":
        if (!isChange) await moveCase(ctx, booking, "NEGOTIATION", { actor, note });
        return tell("changesRequested", { note: text });
      case "renew":
        if (!isChange) await moveCase(ctx, booking, "NEGOTIATION", { actor, note: note ?? "Asked for a renewed quotation" });
        return tell("renewalRequested");
      case "reject": {
        if (isChange) {
          if (answer.close) throw new AppError("ILLEGAL_TRANSITION"); // a confirmed booking is cancelled in its own way (D-038)
        } else if (answer.close) {
          await moveCase(ctx, booking, "CANCELLED", {
            actor,
            reason: told ? note : text,
            set: {
              cancellation: { status: "approved", requestedAt: now, requestedBy: "customer", reason: text, chargePaise: await tastingToKeep(ctx, booking), decidedAt: now, decidedBy: null, note: null },
            },
          });
        } else {
          await moveCase(ctx, booking, "NEGOTIATION", { actor, note });
        }
        return tell("quotationRejected", { reason: text });
      }
    }
  });
  await sendQueuedEmails(ctx, emails);
}

/**
 * Part of deleting an account (SEC-12): prices and lines stay as business records, the person leaves
 * them, and every private link to them stops. Call inside the transaction.
 */
export async function forgetQuotedCustomer(ctx: BusinessContext, customerId: Types.ObjectId): Promise<void> {
  const mine = { businessId: ctx.businessId, customerId };
  const ids = await QuotationRevision.distinct("_id", mine);
  await QuotationRevision.updateMany(
    { ...mine, document: { $ne: null } },
    { $set: { "document.customer": { name: "Deleted customer", phone: "", email: "" } }, $inc: { version: 1 } },
  );
  await QuotationRevision.updateMany({ ...mine, response: { $ne: null } }, { $set: { "response.text": "" }, $inc: { version: 1 } });
  await forgetShareLinks(ctx, "quotation", ids);
}

/** The booking was cancelled: nothing of it can be accepted any more. Call inside the transaction. */
export async function closeQuotations(ctx: BusinessContext, bookingId: Types.ObjectId): Promise<void> {
  const mine = { businessId: ctx.businessId, bookingId };
  await QuotationRevision.updateMany({ ...mine, status: "sent" }, { $set: { status: "superseded" }, $inc: { version: 1 } });
  await QuotationRevision.updateMany({ ...mine, status: "draft" }, { $set: { status: "discarded", archivedAt: new Date() }, $inc: { version: 1 } });
}

/** The first time the customer opens a sent revision. */
export async function markQuotationViewed(ctx: BusinessContext & { customerId: Types.ObjectId }, id: Types.ObjectId): Promise<void> {
  await QuotationRevision.updateOne(
    { _id: id, businessId: ctx.businessId, customerId: ctx.customerId, viewedAt: null, status: { $ne: "draft" } },
    { $set: { viewedAt: new Date() } },
  );
}

/** QT-06: a private, view-only link to one sent revision. The customer may share only their own. */
export async function shareQuotation(
  sharer: OwnerContext & { customerId: Types.ObjectId | null; locale: Locale },
  input: { revisionId: string; days: ShareDays },
): Promise<{ url: string }> {
  await connectDb();
  const row = (await scoped(QuotationRevision, sharer).findOne({
    _id: input.revisionId,
    status: { $nin: ["draft", "discarded"] },
    ...(sharer.customerId ? { customerId: sharer.customerId } : {}),
  })) as QuotationRevisionDoc | null;
  if (!row) throw notFound();
  await enforceRateLimit("shareCreate", "user", sharer.userId.toHexString());
  const { token } = await createShareLink(sharer, { kind: "quotation", resourceId: row._id, days: input.days });
  // The owner's panel is English, but the link goes to the customer.
  return { url: `${getEnv().appUrl}/${sharer.customerId ? sharer.locale : row.locale}/r/${token}` };
}

/** The daily job writes down what every reader already sees (WF-04). Safe to run again. */
export async function expireQuotations(ctx: BusinessContext, today = toLocalDate()): Promise<number> {
  const result = await QuotationRevision.updateMany(
    { businessId: ctx.businessId, status: "sent", validUntil: { $lt: today } },
    { $set: { status: "expired" }, $inc: { version: 1 } },
  );
  return result.modifiedCount;
}
