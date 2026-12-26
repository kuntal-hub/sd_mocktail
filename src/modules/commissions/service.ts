import { Types } from "mongoose";
import { toLocalDate } from "@/core/dates";
import { AppError, conflict, notFound } from "@/core/errors";
import { bookingFigures, commissionAmount, commissionBase, type CommissionBase, isCancelled } from "@/core/finance";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { cleanText } from "@/lib/sanitize";
import type { BookingDoc } from "@/modules/bookings/model";
import { loadBookingMoney } from "@/modules/bookings/money";
import { loadCase } from "@/modules/bookings/service";
import { reopenReward } from "@/modules/referrals/service";
import { recordAudit, runIdempotent } from "@/modules/system/service";
import { Vendor } from "@/modules/vendors/model";
import { Commission } from "./model";
import type { CommissionInput, CommissionPaidInput } from "./schema";

type Owner = BusinessContext & { userId: Types.ObjectId };
const baseUnknown = () => new AppError("VALIDATION", { fieldErrors: { base: "money.errors.baseUnknown" } });

/** Works out a percentage from the booking as it is now. The base must be known: nothing is guessed. */
async function amountFor(owner: Owner, booking: BookingDoc, input: CommissionInput): Promise<{ amountPaise: number; basePaise: number | null }> {
  if (input.basis === "fixed") return { amountPaise: input.amount, basePaise: null };
  const money = await loadBookingMoney(owner, booking);
  if (isCancelled(booking.status) ? money.cancellationChargePaise === null : money.price === null) throw baseUnknown();
  const figures = bookingFigures(money);
  // A vendor's cost of nothing means that no vendor has a job here yet.
  const basePaise = commissionBase(input.base, figures);
  const amountPaise = commissionAmount({ basis: "percent", rateBp: input.rate, base: input.base }, figures);
  if (!basePaise || !amountPaise) throw baseUnknown();
  return { amountPaise, basePaise };
}

/** One commission on one booking. It counts in the profit of that booking until it is voided. */
export async function addCommission(owner: Owner, key: string, input: CommissionInput): Promise<string> {
  const { resultRef } = await withTransaction(() =>
    runIdempotent(owner, { scope: "commission", key, userId: owner.userId }, async () => {
      const booking = await loadCase(owner, input.bookingId);
      const vendor = input.vendorId ? await scoped(Vendor, owner, { includeArchived: true }).findById(input.vendorId) : null;
      if (input.vendorId && !vendor) throw notFound();
      const { amountPaise, basePaise } = await amountFor(owner, booking, input);
      return writeCommission(owner, {
        booking,
        direction: input.direction,
        vendorId: vendor?._id ?? null,
        partyName: vendor?.businessName ?? cleanText(input.partyName),
        terms: input.basis === "fixed" ? null : { rateBp: input.rate, base: input.base, basePaise: basePaise! },
        amountPaise,
        dueDate: input.dueDate || null,
        notes: cleanText(input.notes, { multiline: true }) || null,
      });
    }),
  );
  return resultRef;
}

export interface NewCommission {
  booking: Pick<BookingDoc, "_id" | "bookingNumber" | "enquiryNumber">;
  direction: "payable" | "receivable";
  vendorId: Types.ObjectId | null;
  partyName: string;
  terms: { rateBp: number; base: CommissionBase; basePaise: number } | null;
  amountPaise: number;
  dueDate: string | null;
  notes: string | null;
  referralId?: Types.ObjectId;
}

/** Call inside a transaction. A referral reward that is paid out comes in here too (ADM-05). */
export async function writeCommission(owner: Owner, input: NewCommission): Promise<string> {
  const { booking, terms } = input;
  const [row] = await Commission.create([
    {
      businessId: owner.businessId,
      createdBy: owner.userId,
      bookingId: booking._id,
      direction: input.direction,
      vendorId: input.vendorId,
      partyName: input.partyName,
      amountPaise: input.amountPaise,
      dueDate: input.dueDate,
      notes: input.notes,
      referralId: input.referralId ?? null,
      basis: terms ? ("percent" as const) : ("fixed" as const),
      rateBp: terms?.rateBp ?? null,
      base: terms?.base ?? null,
      basePaise: terms?.basePaise,
    },
  ]);
  if (!row) throw new Error("commission was not created");
  await audit(owner, "payment", "commission.added", row._id, {
    booking: booking.bookingNumber ?? booking.enquiryNumber,
    direction: input.direction,
    amountPaise: input.amountPaise,
  });
  return row._id.toHexString();
}

/** The money has moved, on this day. */
export async function markCommissionPaid(owner: Owner, input: CommissionPaidInput): Promise<void> {
  if (input.paidOn > toLocalDate()) throw new AppError("VALIDATION", { fieldErrors: { paidOn: "money.errors.futureDate" } });
  await withTransaction(async () => {
    const id = new Types.ObjectId(input.id);
    const before = await Commission.findOne({ _id: id, businessId: owner.businessId }).lean();
    if (!before) throw notFound();
    const result = await Commission.updateOne(
      { _id: id, status: "due", version: input.version },
      { $set: { status: "paid", paidOn: input.paidOn, method: input.method, ref: cleanText(input.reference) || null }, $inc: { version: 1 } },
      { runValidators: true },
    );
    if (result.matchedCount === 0) throw conflict();
    await audit(owner, "payment", "commission.paid", id, { amountPaise: before.amountPaise, date: input.paidOn });
  });
}

/** It stays in the list with the reason and no longer counts (PAY-08). */
export async function voidCommission(owner: Owner, input: { id: string; reason: string }): Promise<void> {
  const reason = cleanText(input.reason, { maxLength: 500 });
  await withTransaction(async () => {
    const id = new Types.ObjectId(input.id);
    const before = await Commission.findOneAndUpdate(
      { _id: id, businessId: owner.businessId, status: { $ne: "void" } },
      { $set: { status: "void", voidReason: reason, voidedAt: new Date(), voidedBy: owner.userId }, $inc: { version: 1 } },
      { returnDocument: "before" },
    ).lean();
    if (!before) {
      const exists = await Commission.exists({ _id: id, businessId: owner.businessId });
      throw exists ? new AppError("VALIDATION", { messageKey: "money.errors.alreadyVoid" }) : notFound();
    }
    if (before.referralId) await reopenReward(owner, { commissionId: id });
    await audit(owner, "void", "commission.voided", id, { amountPaise: before.amountPaise, reason });
  });
}

async function audit(owner: Owner, category: "payment" | "void", action: string, id: Types.ObjectId, after: Record<string, unknown>): Promise<void> {
  await recordAudit(owner, {
    actorUserId: owner.userId,
    actorRole: "owner",
    category,
    action,
    entity: "commission",
    entityId: id.toHexString(),
    after,
  });
}
