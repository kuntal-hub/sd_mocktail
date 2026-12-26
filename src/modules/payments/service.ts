import { Types } from "mongoose";
import { toLocalDate } from "@/core/dates";
import { AppError, conflict, notFound } from "@/core/errors";
import { bookingFigures, type BookingMoney, feesTotal, isCancelled, owedToCustomer, received, towardsAdvance } from "@/core/finance";
import { reopenReward } from "@/modules/referrals/service";
import { formatINR } from "@/core/money";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { cleanText } from "@/lib/sanitize";
import type { BookingDoc } from "@/modules/bookings/model";
import { loadBookingMoney } from "@/modules/bookings/money";
import { tellCustomer, tellOwner } from "@/modules/bookings/notices";
import { changeCase, loadCase, moveCase } from "@/modules/bookings/service";
import { confirmCase } from "@/modules/bookings/stages";
import { Customer } from "@/modules/customers/model";
import { finishUpload, type MediaOwner, removeAsset } from "@/modules/media/service";
import { sendQueuedEmails } from "@/modules/notifications/service";
import { issueNumber, recordAudit, runIdempotent } from "@/modules/system/service";
import { undoTastingPayment } from "@/modules/tastings/charge";
import { MAX_WAITING_PER_BOOKING, type PaymentKind } from "./constants";
import { Payment, type PaymentDoc } from "./model";
import { normalReference } from "./queries";
import type { PaidForm, PaymentInput, RefundInput, VerifyInput } from "./schema";

type Owner = BusinessContext & { userId: Types.ObjectId };
type Me = Owner & { customerId: Types.ObjectId };
const asked = (field: string, messageKey: string) => new AppError("VALIDATION", { fieldErrors: { [field]: messageKey } });
const noAgreedPrice = () => new AppError("ILLEGAL_TRANSITION", { messageKey: "money.errors.noAgreedPrice" });

const hasPrice = (b: BookingDoc) => b.agreedPricePaise !== null && b.agreedPricePaise !== undefined;

/** The same reference on another payment that counts or waits (PAY-04). */
async function referenceUsed(ctx: BusinessContext, normal: string | null, except?: Types.ObjectId): Promise<boolean> {
  if (!normal) return false;
  const again = await Payment.exists({
    businessId: ctx.businessId,
    upiRefNormalized: normal,
    status: { $in: ["verified", "awaiting_verification"] },
    ...(except ? { _id: { $ne: except } } : {}),
  });
  return again !== null;
}

const upiOrOther = (method: string, reference: string | null) => ({
  upiRef: method === "upi" ? reference : null,
  txnRef: method === "upi" ? null : reference,
  upiRefNormalized: reference ? normalReference(reference) || null : null,
});

/**
 * What follows once money has been checked: the customer is told, a complete advance confirms the
 * booking, and money that arrives for a cancelled booking has to go back. `before` is the money
 * without this payment.
 */
async function afterVerified(owner: Owner, booking: BookingDoc, before: BookingMoney, amountPaise: number): Promise<{ confirmed: boolean; emails: Types.ObjectId[] }> {
  const emails = await tellCustomer(owner, booking, "advanceReceived", { amount: formatINR(amountPaise) }, hasPrice(booking) ? "/payments" : "");
  const verified = towardsAdvance(received(before.payments) + amountPaise, feesTotal(booking.fees));
  if (booking.status === "AWAITING_ADVANCE" && booking.advanceRequiredPaise != null && verified >= booking.advanceRequiredPaise) {
    const done = await confirmCase(owner, booking, { role: "owner", userId: owner.userId });
    return { confirmed: true, emails: [...emails, ...done.emails] };
  }
  if (booking.status === "CANCELLED") {
    const owedPaise = owedToCustomer(bookingFigures(await loadBookingMoney(owner, booking)));
    if (owedPaise > 0) {
      await moveCase(owner, booking, "REFUND_PENDING", { actor: { role: "owner", userId: owner.userId }, facts: { owedToCustomerPaise: owedPaise } });
      return { confirmed: false, emails };
    }
  }
  // Someone who cancels at this moment works out the refund again, with this money in it.
  await changeCase(owner, booking, {});
  return { confirmed: false, emails };
}

/**
 * Money the owner has really received and checked (PAY-02, PAY-04). It gets its receipt number at
 * once. When it completes the advance, the same transaction confirms the booking.
 */
export async function recordPayment(owner: Owner, key: string, input: PaymentInput): Promise<{ confirmed: boolean }> {
  if (input.paidOn > toLocalDate()) throw asked("paidOn", "money.errors.futureDate");
  const emails: Types.ObjectId[] = [];
  const { resultRef } = await withTransaction(async () => {
    emails.length = 0;
    return runIdempotent(owner, { scope: "payment", key, userId: owner.userId }, async () => {
      const booking = await loadCase(owner, input.bookingId);
      if (!hasPrice(booking) || isCancelled(booking.status)) throw noAgreedPrice();
      const done = await writePayment(owner, booking, input);
      emails.push(...done.emails);
      return done.confirmed ? "confirmed" : "recorded";
    });
  });
  await sendQueuedEmails(owner, emails);
  return { confirmed: resultRef === "confirmed" };
}

type ReceivedMoney = Omit<PaymentInput, "bookingId" | "kind"> & { kind: PaymentKind };

/**
 * Writes one verified payment with its receipt number. Call inside a transaction and send the emails
 * after it. A tasting is paid here too, often before any price is agreed, so then nothing is "too much".
 */
export async function writePayment(owner: Owner, booking: BookingDoc, input: ReceivedMoney): Promise<{ id: Types.ObjectId; confirmed: boolean; emails: Types.ObjectId[] }> {
  const money = await loadBookingMoney(owner, booking);
  const tooMuch = hasPrice(booking) && input.amount > bookingFigures(money).customerOutstandingPaise;
  if (tooMuch && !input.overpaymentOk) throw asked("overpaymentOk", "money.errors.overpayment");
  const refs = upiOrOther(input.method, cleanText(input.reference) || null);
  if (!input.sameReferenceOk && (await referenceUsed(owner, refs.upiRefNormalized))) throw asked("sameReferenceOk", "money.errors.sameReference");
  const { number } = await issueNumber(owner, "RC");
  const [payment] = await Payment.create([
    {
      businessId: owner.businessId,
      createdBy: owner.userId,
      bookingId: booking._id,
      customerId: booking.customerId,
      type: "payment",
      kind: input.kind,
      amountPaise: input.amount,
      date: input.paidOn,
      method: input.method,
      ...refs,
      status: "verified",
      notes: cleanText(input.notes, { multiline: true }) || null,
      submittedBy: "owner",
      verifiedBy: owner.userId,
      verifiedAt: new Date(),
      receiptNumber: number,
      overpaymentConfirmed: tooMuch,
    },
  ]);
  if (!payment) throw new Error("payment was not created");
  await audit(owner, "payment", "payment.recorded", payment._id, { number, booking: booking.bookingNumber, kind: input.kind, amountPaise: input.amount, date: input.paidOn });
  return { id: payment._id, ...(await afterVerified(owner, booking, money, input.amount)) };
}

// ---------------------------------------------------------------------------------------------
// "I have paid" from the customer (PAY-03). It counts nowhere until the owner has checked it.
// ---------------------------------------------------------------------------------------------

const files = (me: Me): MediaOwner => ({ ...me, ownerKind: "customer", ownerId: me.customerId });

/**
 * Notes what the customer says they paid by UPI. The screenshot is checked first; when the rest
 * cannot be saved it is removed again. Which payment it is (advance, part, final) follows from the
 * booking, so nobody has to know our words for it.
 */
export async function submitPayment(me: Me, key: string, input: PaidForm): Promise<void> {
  if (input.paidOn > toLocalDate()) throw asked("paidOn", "money.errors.futureDate");
  const repeated = await Payment.exists({ businessId: me.businessId, bookingId: input.bookingId, customerId: me.customerId, submissionKey: key });
  if (repeated) return; // the same form sent twice
  const proof = input.proofAssetId ? await finishUpload(files(me), new Types.ObjectId(input.proofAssetId), "payment_proof") : null;
  const emails: Types.ObjectId[] = [];
  try {
    await withTransaction(async () => {
      emails.length = 0;
      return runIdempotent(me, { scope: "paymentSubmitted", key, userId: me.userId }, async () => {
        const booking = await loadCase(me, input.bookingId, { customerId: me.customerId });
        if (!hasPrice(booking) || isCancelled(booking.status)) throw new AppError("ILLEGAL_TRANSITION");
        const refs = upiOrOther("upi", cleanText(input.reference));
        const open = await scoped(Payment, me).find({ bookingId: booking._id, type: "payment", status: { $in: ["awaiting_verification", "verified"] } });
        // Only their own booking is looked at, so the answer tells nothing about other people's payments.
        if (open.some((p) => p.upiRefNormalized === refs.upiRefNormalized)) throw asked("reference", "payment.errors.sameReference");
        if (open.filter((p) => p.status === "awaiting_verification").length >= MAX_WAITING_PER_BOOKING) {
          throw new AppError("VALIDATION", { messageKey: "payment.errors.tooMany" });
        }
        const due = bookingFigures(await loadBookingMoney(me, booking)).customerOutstandingPaise;
        const kind: PaymentKind = booking.status === "AWAITING_ADVANCE" ? "advance" : input.amount >= due ? "final" : "partial";
        const [payment] = await Payment.create([
          {
            businessId: me.businessId,
            createdBy: me.userId,
            bookingId: booking._id,
            customerId: me.customerId,
            type: "payment",
            kind,
            amountPaise: input.amount,
            date: input.paidOn,
            method: "upi",
            ...refs,
            status: "awaiting_verification",
            proofAssetId: proof?._id ?? null,
            submittedBy: "customer",
            submissionKey: key,
          },
        ]);
        if (!payment) throw new Error("payment was not created");
        const customer = await scoped(Customer, me).findById(me.customerId);
        emails.push(...(await tellOwner(me, booking, "paymentSubmitted", { name: customer?.name ?? "", amount: formatINR(input.amount) })));
        return payment._id.toHexString();
      });
    });
  } catch (error) {
    if (proof) await removeAsset(files(me), proof._id);
    throw error;
  }
  await sendQueuedEmails(me, emails);
}

async function loadWaiting(owner: Owner, input: { id: string; version: number }): Promise<PaymentDoc> {
  const row = (await scoped(Payment, owner).findById(input.id)) as PaymentDoc | null;
  if (!row) throw notFound();
  if (row.version !== input.version) throw conflict();
  if (row.type !== "payment" || row.status !== "awaiting_verification") throw new AppError("ILLEGAL_TRANSITION");
  return row;
}

async function decide(row: PaymentDoc, set: Record<string, unknown>): Promise<void> {
  const result = await Payment.updateOne({ _id: row._id, status: "awaiting_verification", version: row.version }, { $set: set, $inc: { version: 1 } }, { runValidators: true });
  if (result.matchedCount === 0) throw conflict();
}

/** The owner has seen this money in their account: from now on it counts, and it has a receipt (PAY-04, PAY-05). */
export async function verifyPayment(owner: Owner, input: VerifyInput): Promise<{ confirmed: boolean }> {
  const emails: Types.ObjectId[] = [];
  const confirmed = await withTransaction(async () => {
    emails.length = 0;
    const row = await loadWaiting(owner, input);
    const booking = await loadCase(owner, row.bookingId);
    const money = await loadBookingMoney(owner, booking);
    const due = bookingFigures(money).customerOutstandingPaise;
    if (row.amountPaise! > due && !input.overpaymentOk) throw asked("overpaymentOk", "money.errors.overpayment");
    if (!input.sameReferenceOk && (await referenceUsed(owner, row.upiRefNormalized ?? null, row._id))) throw asked("sameReferenceOk", "money.errors.sameReference");
    const { number } = await issueNumber(owner, "RC");
    await decide(row, { status: "verified", verifiedBy: owner.userId, verifiedAt: new Date(), receiptNumber: number, overpaymentConfirmed: row.amountPaise! > due });
    await audit(owner, "payment", "payment.verified", row._id, { number, booking: booking.bookingNumber, amountPaise: row.amountPaise, date: row.date });
    const after = await afterVerified(owner, booking, money, row.amountPaise!);
    emails.push(...after.emails);
    return after.confirmed;
  });
  await sendQueuedEmails(owner, emails);
  return { confirmed };
}

/** The money did not arrive, or not like this. The customer reads why. */
export async function rejectPayment(owner: Owner, input: { id: string; version: number; reason: string }): Promise<void> {
  const reason = cleanText(input.reason, { multiline: true, maxLength: 500 });
  const emails = await withTransaction(async () => {
    const row = await loadWaiting(owner, input);
    await decide(row, { status: "rejected", rejectReason: reason });
    await audit(owner, "payment", "payment.rejected", row._id, { amountPaise: row.amountPaise, reason });
    return tellCustomer(owner, await loadCase(owner, row.bookingId), "paymentRejected", { amount: formatINR(row.amountPaise!), reason }, "/payments");
  });
  await sendQueuedEmails(owner, emails);
}

// ---------------------------------------------------------------------------------------------
// Refunds (PAY-06, §16.2)
// ---------------------------------------------------------------------------------------------

/**
 * Money that goes back, or a price that becomes lower.
 * - cancellation, overpayment: only what is owed, and only when it was really paid out;
 * - price_reduction: lowers the price. `paid` says whether money went back; otherwise the customer
 *   simply pays less, and nothing has moved.
 * When nothing is owed any more on a cancelled booking, it is Refunded.
 */
export async function recordRefund(owner: Owner, key: string, input: RefundInput): Promise<void> {
  if (input.paidOn > toLocalDate()) throw asked("paidOn", "money.errors.futureDate");
  const emails: Types.ObjectId[] = [];
  await withTransaction(async () => {
    emails.length = 0;
    return runIdempotent(owner, { scope: "refund", key, userId: owner.userId }, async () => {
      const refund = await writeRefund(owner, input);
      emails.push(...refund.emails);
      return refund.id;
    });
  });
  await sendQueuedEmails(owner, emails);
}

/** Call inside a transaction and send the emails after it. A referral reward comes in here too (ADM-05). */
export async function writeRefund(owner: Owner, input: RefundInput): Promise<{ id: string; emails: Types.ObjectId[] }> {
  const booking = await loadCase(owner, input.bookingId);
  const cancelled = isCancelled(booking.status);
  // A closed request without a price can still hold money of a tasting that goes back.
  if ((!hasPrice(booking) && !cancelled) || (input.kind === "cancellation") !== cancelled) throw new AppError("ILLEGAL_TRANSITION");
  const before = bookingFigures(await loadBookingMoney(owner, booking));
  const isReduction = input.kind === "price_reduction";
  const paid = !isReduction || input.paid;
  const heldPaise = before.receivedPaise - before.refundedPaise;
  if (isReduction && input.amount > before.agreedPaise - before.priceReductionPaise) throw asked("amount", "money.errors.moreThanPrice");
  if (paid && input.amount > heldPaise) throw asked("amount", "money.errors.moreThanReceived");
  if (!isReduction && input.amount > owedToCustomer(before)) throw asked("amount", "money.errors.moreThanOwed");
  const reason = cleanText(input.reason, { multiline: true, maxLength: 500 });
  const [refund] = await Payment.create([
    {
      businessId: owner.businessId,
      createdBy: owner.userId,
      bookingId: booking._id,
      customerId: booking.customerId,
      type: "refund",
      refundKind: input.kind,
      amountPaise: input.amount,
      date: input.paidOn,
      method: input.method,
      ...upiOrOther(input.method, paid ? cleanText(input.reference) || null : null),
      // A reduction that is granted but not paid out lowers the price; no money has moved.
      status: paid ? "verified" : "awaiting_verification",
      reason,
      submittedBy: "owner",
      verifiedBy: paid ? owner.userId : null,
      verifiedAt: paid ? new Date() : null,
    },
  ]);
  if (!refund) throw new Error("refund was not created");
  await audit(owner, "payment", paid ? "refund.paid" : "refund.granted", refund._id, {
    booking: booking.bookingNumber,
    kind: input.kind,
    amountPaise: input.amount,
    date: input.paidOn,
    reason,
  });
  const emails = await tellCustomer(owner, booking, paid ? "refundSent" : "priceReduced", { amount: formatINR(input.amount) }, "/payments");
  const owedPaise = owedToCustomer(bookingFigures(await loadBookingMoney(owner, booking)));
  if (booking.status === "REFUND_PENDING" && owedPaise === 0) {
    await moveCase(owner, booking, "REFUNDED", { actor: { role: "owner", userId: owner.userId }, facts: { owedToCustomerPaise: owedPaise } });
  } else {
    await changeCase(owner, booking, {});
  }
  return { id: refund._id.toHexString(), emails };
}

/** A payment or refund entered by mistake stays visible, with the reason, and no longer counts (PAY-08). */
export async function voidPayment(owner: Owner, input: { id: string; reason: string }): Promise<void> {
  const reason = cleanText(input.reason, { maxLength: 500 });
  await withTransaction(async () => {
    const before = await Payment.findOne({ _id: input.id, businessId: owner.businessId }).lean();
    if (!before) throw notFound();
    // What a customer sent in is rejected, so that they hear about it, never quietly made void.
    if (before.type === "payment" && before.status === "awaiting_verification") throw new AppError("ILLEGAL_TRANSITION");
    const result = await Payment.updateOne(
      { _id: before._id, status: { $in: ["verified", "awaiting_verification"] } },
      { $set: { status: "void", voidReason: reason, voidedAt: new Date(), voidedBy: owner.userId }, $inc: { version: 1 } },
    );
    if (result.matchedCount === 0) throw new AppError("VALIDATION", { messageKey: "money.errors.alreadyVoid" });
    if (before.type === "refund") await reopenReward(owner, { refundId: before._id });
    if (before.kind === "tasting") await undoTastingPayment(owner, before);
    await audit(owner, "void", before.type === "refund" ? "refund.voided" : "payment.voided", before._id, {
      number: before.receiptNumber,
      amountPaise: before.amountPaise,
      reason,
    });
  });
}

async function audit(owner: Owner, category: "payment" | "void", action: string, id: Types.ObjectId, after: Record<string, unknown>): Promise<void> {
  await recordAudit(owner, { actorUserId: owner.userId, actorRole: "owner", category, action, entity: "payment", entityId: id.toHexString(), after });
}
