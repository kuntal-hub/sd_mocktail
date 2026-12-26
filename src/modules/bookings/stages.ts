import type { Types } from "mongoose";
import { AppError, conflict } from "@/core/errors";
import { bookingFigures, feesTotal, owedToCustomer, received, towardsAdvance } from "@/core/finance";
import { formatINR } from "@/core/money";
import { canCancel } from "@/core/workflow";
import type { BusinessContext } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { cleanText } from "@/lib/sanitize";
import { cancelAllWork, finishAllWork, moveVendorDays, settleVendors } from "@/modules/assignments/service";
import { sendQueuedEmails } from "@/modules/notifications/service";
import { closeQuotations } from "@/modules/quotations/service";
import { recordAudit } from "@/modules/system/service";
import type { BookingDoc } from "./model";
import { loadBookingMoney } from "./money";
import { tastingToKeep } from "./tasting-kept";
import { tellCustomer } from "./notices";
import type { CaseDetailsInput } from "./schema";
import { type CaseActor, changeCase, declineOpenChanges, loadCase, moveCase, type OwnerContext, writeCaseDetails } from "./service";

/**
 * The steps of a booking that also touch money and vendors. This file writes nothing itself: it calls
 * the services of each module inside one transaction.
 */

const byOwner = (owner: OwnerContext): CaseActor => ({ role: "owner", userId: owner.userId });

/** Awaiting Advance → Confirmed (7.8), with everything that follows. Call inside a transaction. */
export async function confirmCase(
  ctx: BusinessContext,
  booking: BookingDoc,
  actor: CaseActor,
  reason?: string,
): Promise<{ booking: BookingDoc; emails: Types.ObjectId[] }> {
  const { payments } = await loadBookingMoney(ctx, booking);
  const confirmed = await moveCase(ctx, booking, "CONFIRMED", {
    actor,
    facts: { advance: { requiredPaise: booking.advanceRequiredPaise ?? null, verifiedPaise: towardsAdvance(received(payments), feesTotal(booking.fees)) } },
    reason,
  });
  const told = await tellCustomer(ctx, confirmed, "bookingConfirmed");
  const settled = await settleVendors(ctx, confirmed);
  return { booking: settled.booking, emails: [...told, ...settled.emails] };
}

/** The advance is not there yet, but the owner holds the date anyway, with a reason in the log. */
export async function confirmWithoutAdvance(owner: OwnerContext, input: { id: string; version: number; reason: string }): Promise<void> {
  const emails = await withTransaction(async () => {
    const booking = await loadCase(owner, input.id);
    if (booking.version !== input.version) throw conflict();
    return (await confirmCase(owner, booking, byOwner(owner), cleanText(input.reason, { maxLength: 500 }))).emails;
  });
  await sendQueuedEmails(owner, emails);
}

/** Event details; when the day changed the vendors' days move too, and a service done by us may complete the team. */
export async function saveDetails(owner: OwnerContext, input: CaseDetailsInput): Promise<void> {
  const emails = await withTransaction(async () => {
    await writeCaseDetails(owner, input);
    const booking = await loadCase(owner, input.id);
    const moved = await moveVendorDays(owner, booking);
    return [...moved, ...(await settleVendors(owner, booking)).emails];
  });
  await sendQueuedEmails(owner, emails);
}

/** Vendor Assigned → Preparation → In Progress, when the owner says so instead of a vendor. */
export async function advanceStage(owner: OwnerContext, input: { id: string; version: number; to: "PREPARATION" | "IN_PROGRESS" }): Promise<void> {
  await withTransaction(async () => {
    const booking = await loadCase(owner, input.id);
    if (booking.version !== input.version) throw conflict();
    await moveCase(owner, booking, input.to, { actor: byOwner(owner) });
  });
}

export async function completeCase(owner: OwnerContext, input: { id: string; version: number }): Promise<void> {
  const emails = await withTransaction(async () => {
    const booking = await loadCase(owner, input.id);
    if (booking.version !== input.version) throw conflict();
    // Reports put a booking into the month of its event (§16.2), so the day must be known.
    if (!booking.eventDate) throw new AppError("ILLEGAL_TRANSITION", { messageKey: "booking.errors.dateNeeded" });
    await finishAllWork(owner, booking);
    const now = new Date();
    const open = booking.cancellation?.status === "requested" ? { ...booking.cancellation, status: "declined", decidedAt: now, decidedBy: owner.userId } : null;
    const done = await moveCase(owner, booking, "COMPLETED", { actor: byOwner(owner), at: now, set: { completedAt: now, ...(open ? { cancellation: open } : {}) } });
    await declineOpenChanges(owner, booking._id);
    return tellCustomer(owner, done, "eventCompleted");
  });
  await sendQueuedEmails(owner, emails);
}

/**
 * Cancels a booking, asked by the customer or by the owner's own decision (D-038). The charge is
 * always the owner's: 0 is an answer, nothing is assumed. Vendors are freed, open quotations close,
 * and when money must go back the booking waits for the refund.
 */
export async function cancelCase(
  owner: OwnerContext,
  input: { id: string; version: number; chargePaise: number; reason: string; note: string },
): Promise<void> {
  const emails = await withTransaction(async () => {
    const booking = await loadCase(owner, input.id);
    if (booking.version !== input.version) throw conflict();
    if (!canCancel(booking.status)) throw new AppError("ILLEGAL_TRANSITION");
    // Without an agreed price only a tasting that was paid can be kept (D-037).
    const mostPaise = (booking.agreedPricePaise ?? 0) + (await tastingToKeep(owner, booking));
    if (input.chargePaise > mostPaise) {
      throw new AppError("VALIDATION", { fieldErrors: { charge: mostPaise === 0 ? "booking.errors.noCharge" : "booking.errors.chargeTooHigh" } });
    }
    const asked = booking.cancellation?.status === "requested" ? booking.cancellation : null;
    const now = new Date();
    const reason = cleanText(input.reason, { multiline: true, maxLength: 1000 });
    const cancelled = await moveCase(owner, booking, "CANCELLED", {
      actor: byOwner(owner),
      reason,
      at: now,
      set: {
        cancellation: {
          status: "approved",
          requestedAt: asked?.requestedAt ?? now,
          requestedBy: asked ? "customer" : "owner",
          reason: asked?.reason ?? reason,
          chargePaise: input.chargePaise,
          decidedAt: now,
          decidedBy: owner.userId,
          note: cleanText(input.note, { multiline: true, maxLength: 1000 }) || null,
        },
      },
    });
    await recordAudit(owner, {
      actorUserId: owner.userId,
      actorRole: "owner",
      category: "status",
      action: "booking.cancelled",
      entity: "booking",
      entityId: input.id,
      after: { chargePaise: input.chargePaise, reason },
    });
    const freed = await cancelAllWork(owner, cancelled);
    await closeQuotations(owner, booking._id);
    await declineOpenChanges(owner, booking._id);
    const owedPaise = owedToCustomer(bookingFigures(await loadBookingMoney(owner, cancelled)));
    if (owedPaise > 0) {
      await moveCase(owner, cancelled, "REFUND_PENDING", { actor: { role: "system", userId: null }, facts: { owedToCustomerPaise: owedPaise }, at: new Date(now.getTime() + 1) });
    }
    const told = await tellCustomer(owner, cancelled, "bookingCancelled", (locale) => ({
      charge: input.chargePaise > 0 ? formatINR(input.chargePaise) : locale === "bn" ? "নেই" : "none",
    }));
    return [...freed, ...told];
  });
  await sendQueuedEmails(owner, emails);
}

/** The owner does not cancel; the customer reads why and the booking goes on. */
export async function declineCancellation(owner: OwnerContext, input: { id: string; version: number; note: string }): Promise<void> {
  const emails = await withTransaction(async () => {
    const booking = await loadCase(owner, input.id);
    if (booking.version !== input.version) throw conflict();
    if (booking.cancellation?.status !== "requested") throw new AppError("ILLEGAL_TRANSITION");
    const note = cleanText(input.note, { multiline: true, maxLength: 1000 });
    const after = await changeCase(owner, booking, {
      cancellation: { ...booking.cancellation, status: "declined", decidedAt: new Date(), decidedBy: owner.userId, note },
    });
    return tellCustomer(owner, after, "cancellationDeclined", { note });
  });
  await sendQueuedEmails(owner, emails);
}
