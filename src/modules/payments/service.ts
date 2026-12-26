import type { Types } from "mongoose";
import { toLocalDate } from "@/core/dates";
import { AppError, notFound } from "@/core/errors";
import { bookingFigures, isCancelled, received } from "@/core/finance";
import { formatINR } from "@/core/money";
import type { BusinessContext } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { cleanText } from "@/lib/sanitize";
import { loadBookingMoney } from "@/modules/bookings/money";
import { tellCustomer } from "@/modules/bookings/notices";
import { changeCase, loadCase } from "@/modules/bookings/service";
import { confirmCase } from "@/modules/bookings/stages";
import { sendQueuedEmails } from "@/modules/notifications/service";
import { issueNumber, recordAudit, runIdempotent } from "@/modules/system/service";
import { Payment } from "./model";
import { normalReference } from "./queries";
import type { PaymentInput } from "./schema";

type Owner = BusinessContext & { userId: Types.ObjectId };
const asked = (field: string, messageKey: string) => new AppError("VALIDATION", { fieldErrors: { [field]: messageKey } });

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
      if (booking.agreedPricePaise === null || booking.agreedPricePaise === undefined || isCancelled(booking.status)) {
        throw new AppError("ILLEGAL_TRANSITION", { messageKey: "money.errors.noAgreedPrice" });
      }
      const money = await loadBookingMoney(owner, booking);
      const due = bookingFigures(money).customerOutstandingPaise;
      if (input.amount > due && !input.overpaymentOk) throw asked("overpaymentOk", "money.errors.overpayment");
      const reference = cleanText(input.reference) || null;
      const isUpi = input.method === "upi";
      const normal = reference ? normalReference(reference) || null : null;
      if (normal && !input.sameReferenceOk) {
        const again = await Payment.exists({ businessId: owner.businessId, upiRefNormalized: normal, status: { $in: ["verified", "awaiting_verification"] } });
        if (again) throw asked("sameReferenceOk", "money.errors.sameReference");
      }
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
          upiRef: isUpi ? reference : null,
          upiRefNormalized: normal,
          txnRef: isUpi ? null : reference,
          status: "verified",
          notes: cleanText(input.notes, { multiline: true }) || null,
          submittedBy: "owner",
          verifiedBy: owner.userId,
          verifiedAt: new Date(),
          receiptNumber: number,
          overpaymentConfirmed: input.amount > due,
        },
      ]);
      if (!payment) throw new Error("payment was not created");
      await recordAudit(owner, {
        actorUserId: owner.userId,
        actorRole: "owner",
        category: "payment",
        action: "payment.recorded",
        entity: "payment",
        entityId: payment._id.toHexString(),
        after: { number, booking: booking.bookingNumber, amountPaise: input.amount, date: input.paidOn },
      });
      emails.push(...(await tellCustomer(owner, booking, "advanceReceived", { amount: formatINR(input.amount) })));
      const verified = received(money.payments) + input.amount;
      if (booking.status !== "AWAITING_ADVANCE" || booking.advanceRequiredPaise == null || verified < booking.advanceRequiredPaise) {
        // Someone who cancels at this moment works out the refund again, with this money in it.
        await changeCase(owner, booking, {});
        return "recorded";
      }
      emails.push(...(await confirmCase(owner, booking, { role: "owner", userId: owner.userId })).emails);
      return "confirmed";
    });
  });
  await sendQueuedEmails(owner, emails);
  return { confirmed: resultRef === "confirmed" };
}

/** A payment entered by mistake stays visible, with the reason, and no longer counts (PAY-08). */
export async function voidPayment(owner: Owner, input: { id: string; reason: string }): Promise<void> {
  const reason = cleanText(input.reason, { maxLength: 500 });
  await withTransaction(async () => {
    const before = await Payment.findOne({ _id: input.id, businessId: owner.businessId }).lean();
    if (!before) throw notFound();
    const result = await Payment.updateOne(
      { _id: before._id, status: { $in: ["verified", "awaiting_verification"] } },
      { $set: { status: "void", voidReason: reason, voidedAt: new Date(), voidedBy: owner.userId }, $inc: { version: 1 } },
    );
    if (result.matchedCount === 0) throw new AppError("VALIDATION", { messageKey: "money.errors.alreadyVoid" });
    await recordAudit(owner, {
      actorUserId: owner.userId,
      actorRole: "owner",
      category: "void",
      action: "payment.voided",
      entity: "payment",
      entityId: input.id,
      after: { number: before.receiptNumber, amountPaise: before.amountPaise, reason },
    });
  });
}
