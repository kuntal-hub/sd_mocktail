import { Types } from "mongoose";
import { toLocalDate } from "@/core/dates";
import { AppError, conflict, notFound } from "@/core/errors";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { getTranslator } from "@/lib/i18n/translator";
import { cleanText } from "@/lib/sanitize";
import { Booking, type BookingDoc } from "@/modules/bookings/model";
import { Settings } from "@/modules/business/model";
import { writeCommission } from "@/modules/commissions/service";
import { Customer } from "@/modules/customers/model";
import { sendQueuedEmails } from "@/modules/notifications/service";
import { openCustomerAccounts } from "@/modules/payments/due";
import { writeRefund } from "@/modules/payments/service";
import { recordAudit } from "@/modules/system/service";
import { Referral, type ReferralDoc } from "./model";
import type { ReferralSettingsInput } from "./schema";

/* Owner only (ADM-05). */

type Owner = BusinessContext & { userId: Types.ObjectId };

export async function saveReferralSettings(owner: Owner, input: ReferralSettingsInput): Promise<void> {
  await withTransaction(async () => {
    const after = { enabled: input.enabled, rewardKind: input.rewardKind, ...(input.enabled ? { rewardPaise: input.reward } : {}) };
    const result = await Settings.updateOne(
      { businessId: owner.businessId, version: input.version },
      { $set: Object.fromEntries(Object.entries(after).map(([k, v]) => [`referral.${k}`, v])), $inc: { version: 1 } },
      { runValidators: true },
    );
    if (result.matchedCount === 0) throw conflict();
    await audit(owner, "settings", "settings.referrals_changed", "settings", owner.businessId, after);
  });
}

/**
 * The reward becomes exactly one record in the accounts: a commission on the friend's booking, or a
 * price reduction on a booking of the customer who told them. Making that record void opens it again.
 */
export async function approveReward(owner: Owner, input: { id: string; version: number; bookingId: string }): Promise<void> {
  const emails: Types.ObjectId[] = [];
  await withTransaction(async () => {
    emails.length = 0;
    const row = await undecided(owner, input);
    const friendsBooking = (await scoped(Booking, owner).findOne({ customerId: row.refereeCustomerId, status: "COMPLETED" }).sort({ eventDate: 1, _id: 1 })) as BookingDoc | null;
    if (!friendsBooking) throw new AppError("ILLEGAL_TRANSITION");
    const link = row.rewardKind === "payout" ? await payOut(owner, row, friendsBooking) : await makeCheaper(owner, row, input.bookingId, emails);
    await decide(owner, input, { status: "approved", ...link });
    await audit(owner, "approval", "referral.approved", "referral", row._id, { rewardPaise: row.rewardPaise, kind: row.rewardKind });
  });
  await sendQueuedEmails(owner, emails);
}

export async function rejectReward(owner: Owner, input: { id: string; version: number; reason: string }): Promise<void> {
  await withTransaction(async () => {
    const row = await undecided(owner, input);
    const rejectReason = cleanText(input.reason, { maxLength: 500 });
    await decide(owner, input, { status: "rejected", rejectReason });
    await audit(owner, "approval", "referral.rejected", "referral", row._id, { reason: rejectReason });
  });
}

async function undecided(owner: Owner, input: { id: string }): Promise<ReferralDoc> {
  const row = (await scoped(Referral, owner).findById(input.id)) as ReferralDoc | null;
  if (!row) throw notFound();
  if (row.status !== "pending") throw new AppError("ILLEGAL_TRANSITION");
  return row;
}

/** The version makes two decisions at the same moment one. */
async function decide(owner: Owner, input: { id: string; version: number }, set: Record<string, unknown>): Promise<void> {
  const result = await Referral.updateOne(
    { _id: new Types.ObjectId(input.id), businessId: owner.businessId, status: "pending", version: input.version },
    { $set: { ...set, decidedBy: owner.userId, decidedAt: new Date() }, $inc: { version: 1 } },
    { runValidators: true },
  );
  if (result.matchedCount === 0) throw conflict();
}

async function payOut(owner: Owner, row: ReferralDoc, booking: BookingDoc) {
  const person = await scoped(Customer, owner, { includeArchived: true }).findById(row.referrerCustomerId);
  const id = await writeCommission(owner, {
    booking, direction: "payable", vendorId: null, partyName: person?.name || "Customer", terms: null, amountPaise: row.rewardPaise!, dueDate: null,
    notes: `Reward for a referral, code ${row.code}`, referralId: row._id,
  });
  return { commissionId: new Types.ObjectId(id) };
}

async function makeCheaper(owner: Owner, row: ReferralDoc, bookingId: string, emails: Types.ObjectId[]) {
  const mine = (await openCustomerAccounts(owner, toLocalDate())).find((a) => a.bookingId === bookingId && a.customerId === row.referrerCustomerId.toHexString());
  if (!mine || mine.outstandingPaise < row.rewardPaise!) throw new AppError("VALIDATION", { fieldErrors: { bookingId: "money.errors.rewardBooking" } });
  const t = await getTranslator(mine.locale, "referral");
  const refund = await writeRefund(owner, {
    bookingId, kind: "price_reduction", paid: false, amount: row.rewardPaise!, paidOn: toLocalDate(), method: "other", reference: "", reason: t("reason"),
  });
  emails.push(...refund.emails);
  return { refundId: new Types.ObjectId(refund.id) };
}

async function audit(owner: Owner, category: "settings" | "approval", action: string, entity: string, id: Types.ObjectId, after: Record<string, unknown>): Promise<void> {
  await recordAudit(owner, { actorUserId: owner.userId, actorRole: "owner", category, action, entity, entityId: id.toHexString(), after });
}
