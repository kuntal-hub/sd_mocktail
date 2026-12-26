import type { Types } from "mongoose";
import { toLocalDate } from "@/core/dates";
import { AppError, notFound } from "@/core/errors";
import { isCancelled, type VendorCost, vendorCost, vendorPaid } from "@/core/finance";
import { formatINR } from "@/core/money";
import { isOpenAssignment } from "@/core/workflow";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { updateVersioned } from "@/lib/db/versioned";
import { cleanText } from "@/lib/sanitize";
import { VendorAssignment, type VendorAssignmentDoc } from "@/modules/assignments/model";
import { tellVendor } from "@/modules/assignments/service";
import { loadCase } from "@/modules/bookings/service";
import { sendQueuedEmails } from "@/modules/notifications/service";
import { issueNumber, recordAudit, runIdempotent } from "@/modules/system/service";
import { VendorPayment } from "./model";
import { vendorMoney } from "./queries";
import type { VendorPaymentInput } from "./schema";

type Owner = BusinessContext & { userId: Types.ObjectId };
const asked = (field: string, messageKey: string) => new AppError("VALIDATION", { fieldErrors: { [field]: messageKey } });

async function loadWork(owner: Owner, id: string | Types.ObjectId): Promise<VendorAssignmentDoc> {
  const work = (await scoped(VendorAssignment, owner).findById(id)) as VendorAssignmentDoc | null;
  if (!work) throw notFound();
  return work;
}

async function moneyOf(owner: Owner, work: VendorAssignmentDoc): Promise<VendorCost> {
  const payments = await vendorMoney(owner, [work.bookingId]);
  return {
    status: work.status,
    agreedCostPaise: work.agreedCostPaise ?? null,
    settledCostPaise: work.settledCostPaise ?? null,
    payments: payments.get(work._id.toHexString()) ?? [],
  };
}

/**
 * Money to a vendor, or money they gave back (PAY-07). It never becomes an expense: the agreed cost
 * already counts in the profit, and this only says how much of it is paid. Paying more than agreed
 * needs the owner's yes (PAY-09).
 */
export async function recordVendorPayment(owner: Owner, key: string, input: VendorPaymentInput): Promise<void> {
  if (input.paidOn > toLocalDate()) throw asked("paidOn", "money.errors.futureDate");
  const emails: Types.ObjectId[] = [];
  await withTransaction(async () => {
    emails.length = 0;
    return runIdempotent(owner, { scope: "vendorPayment", key, userId: owner.userId }, async () => {
      const work = await loadWork(owner, input.assignmentId);
      const booking = await loadCase(owner, work.bookingId);
      const money = await moneyOf(owner, work);
      const isPayment = input.type === "payment";
      if (isPayment && money.agreedCostPaise === null) {
        throw new AppError("ILLEGAL_TRANSITION", { messageKey: "money.errors.noVendorPrice" });
      }
      const paidPaise = vendorPaid(money);
      const duePaise = (vendorCost(money, isCancelled(booking.status)) ?? 0) - paidPaise;
      if (isPayment && input.amount > duePaise && !input.overAgreedOk) throw asked("overAgreedOk", "money.errors.overAgreed");
      if (!isPayment && input.amount > paidPaise) throw asked("amount", "money.errors.moreThanPaid");
      const { number } = await issueNumber(owner, "VP");
      const [row] = await VendorPayment.create([
        {
          businessId: owner.businessId,
          createdBy: owner.userId,
          number,
          vendorId: work.vendorId,
          assignmentId: work._id,
          bookingId: work.bookingId,
          type: input.type,
          kind: isPayment ? input.kind : null,
          amountPaise: input.amount,
          date: input.paidOn,
          method: input.method,
          ref: cleanText(input.reference) || null,
          notes: cleanText(input.notes, { multiline: true }) || null,
          overAgreedConfirmed: isPayment && input.amount > duePaise,
        },
      ]);
      if (!row) throw new Error("vendor payment was not created");
      // Two payments at the same moment would each see the other's money as still due.
      await updateVersioned<VendorAssignmentDoc>(VendorAssignment, owner, work._id, work.version, { $set: {} });
      await recordAudit(owner, {
        actorUserId: owner.userId,
        actorRole: "owner",
        category: "payment",
        action: isPayment ? "vendor_payment.recorded" : "vendor_payment.returned",
        entity: "vendorPayment",
        entityId: row._id.toHexString(),
        after: { number, booking: booking.bookingNumber, amountPaise: input.amount, date: input.paidOn },
      });
      if (isPayment) emails.push(...(await tellVendor(owner, booking, work, "vendorPaid", () => ({ amount: formatINR(input.amount) }))));
      return row._id.toHexString();
    });
  });
  await sendQueuedEmails(owner, emails);
}

/** After a cancellation the owner writes down what the vendor keeps; until then it is what they were paid. */
export async function settleVendor(owner: Owner, input: { assignmentId: string; version: number; amount: number }): Promise<void> {
  await withTransaction(async () => {
    const work = await loadWork(owner, input.assignmentId);
    const booking = await loadCase(owner, work.bookingId);
    const fellThrough = isCancelled(booking.status) || (work.status !== "completed" && !isOpenAssignment(work.status));
    if (!fellThrough || work.agreedCostPaise === null || work.agreedCostPaise === undefined) throw new AppError("ILLEGAL_TRANSITION");
    if (input.amount > work.agreedCostPaise) throw asked("amount", "money.errors.settledTooHigh");
    await updateVersioned<VendorAssignmentDoc>(VendorAssignment, owner, work._id, input.version, { $set: { settledCostPaise: input.amount } });
    await recordAudit(owner, {
      actorUserId: owner.userId,
      actorRole: "owner",
      category: "payment",
      action: "vendor_payment.settled",
      entity: "vendorAssignment",
      entityId: input.assignmentId,
      changes: [{ field: "settledCostPaise", from: work.settledCostPaise ?? null, to: input.amount }],
    });
  });
}

/** A mistake stays visible with its reason and no longer counts (PAY-08). */
export async function voidVendorPayment(owner: Owner, input: { id: string; reason: string }): Promise<void> {
  const reason = cleanText(input.reason, { maxLength: 500 });
  await withTransaction(async () => {
    const before = await VendorPayment.findOne({ _id: input.id, businessId: owner.businessId }).lean();
    if (!before) throw notFound();
    const result = await VendorPayment.updateOne(
      { _id: before._id, status: "recorded" },
      { $set: { status: "void", voidReason: reason, voidedAt: new Date(), voidedBy: owner.userId }, $inc: { version: 1 } },
    );
    if (result.matchedCount === 0) throw new AppError("VALIDATION", { messageKey: "money.errors.alreadyVoid" });
    await recordAudit(owner, {
      actorUserId: owner.userId,
      actorRole: "owner",
      category: "void",
      action: "vendor_payment.voided",
      entity: "vendorPayment",
      entityId: input.id,
      after: { number: before.number, amountPaise: before.amountPaise, reason },
    });
  });
}
