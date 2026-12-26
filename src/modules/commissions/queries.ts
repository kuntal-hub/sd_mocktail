import { Types } from "mongoose";
import { limits } from "@/config/limits";
import { toLocalDate } from "@/core/dates";
import type { CommissionBase, CommissionMoney } from "@/core/finance";
import { sum } from "@/core/money";
import type { PaymentMethod } from "@/core/payment-methods";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { Booking } from "@/modules/bookings/model";
import type { CommissionDirection, CommissionView } from "./constants";
import { Commission, type CommissionDoc } from "./model";

/** Owner only: commissions are never shown to customers or vendors (SEC-03). */

export const toCommissionMoney = (r: CommissionDoc): CommissionMoney => ({
  direction: r.direction,
  amountPaise: r.amountPaise!,
  status: r.status,
  paidOn: r.paidOn ?? null,
});

/** The rows as core/finance reads them, by booking. */
export async function commissionMoney(ctx: BusinessContext, bookingIds: Types.ObjectId[]): Promise<Map<string, CommissionMoney[]>> {
  const rows = (await scoped(Commission, ctx).find({ bookingId: { $in: bookingIds } })) as CommissionDoc[];
  const result = new Map<string, CommissionMoney[]>();
  for (const r of rows) {
    const id = r.bookingId.toHexString();
    result.set(id, [...(result.get(id) ?? []), toCommissionMoney(r)]);
  }
  return result;
}

/** Commissions whose money moved in the period, for cash flow. */
export async function paidCommissions(ctx: BusinessContext, period: { from: string | null; to: string | null }): Promise<CommissionMoney[]> {
  await connectDb();
  const day = { ...(period.from ? { $gte: period.from } : {}), ...(period.to ? { $lte: period.to } : {}) };
  const rows = await scoped(Commission, ctx).find({ status: "paid", ...(Object.keys(day).length > 0 ? { paidOn: day } : {}) });
  return (rows as CommissionDoc[]).map(toCommissionMoney);
}

export interface CommissionRow {
  id: string;
  version: number;
  bookingId: string;
  bookingNumber: string;
  direction: CommissionDirection;
  party: string;
  rateBp: number | null;
  base: CommissionBase | null;
  basePaise: number | null;
  amountPaise: number;
  dueDate: string | null;
  overdue: boolean;
  notes: string | null;
  isReferral: boolean;
  status: "due" | "paid" | "void";
  paidOn: string | null;
  method: PaymentMethod | null;
  reference: string | null;
  voidReason: string | null;
}

async function toRows(owner: BusinessContext, rows: CommissionDoc[]): Promise<CommissionRow[]> {
  const bookings = await scoped(Booking, owner).find({ _id: { $in: rows.map((r) => r.bookingId) } });
  const numbers = new Map(bookings.map((b) => [b._id.toHexString(), b.bookingNumber ?? b.enquiryNumber]));
  const today = toLocalDate();
  return rows.map((r) => ({
    id: r._id.toHexString(),
    version: r.version,
    bookingId: r.bookingId.toHexString(),
    bookingNumber: numbers.get(r.bookingId.toHexString()) ?? "",
    direction: r.direction,
    party: r.partyName,
    rateBp: r.rateBp ?? null,
    base: r.base ?? null,
    basePaise: r.basePaise ?? null,
    amountPaise: r.amountPaise!,
    dueDate: r.dueDate ?? null,
    overdue: r.status === "due" && Boolean(r.dueDate && r.dueDate < today),
    notes: r.notes ?? null,
    isReferral: Boolean(r.referralId),
    status: r.status,
    paidOn: r.paidOn ?? null,
    method: r.method ?? null,
    reference: r.ref ?? null,
    voidReason: r.voidReason ?? null,
  }));
}

export async function listBookingCommissions(owner: BusinessContext, bookingId: string): Promise<CommissionRow[]> {
  await connectDb();
  const rows = await scoped(Commission, owner).find({ bookingId: new Types.ObjectId(bookingId) }).sort({ createdAt: 1, _id: 1 });
  return toRows(owner, rows as CommissionDoc[]);
}

export async function listCommissions(owner: BusinessContext, { view, page }: { view: CommissionView; page: number }): Promise<{ items: CommissionRow[]; totalPages: number }> {
  await connectDb();
  const size = limits.pagination.defaultPageSize;
  const commissions = scoped(Commission, owner);
  const [rows, total] = await Promise.all([
    commissions.find({ status: view }).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * size).limit(size),
    commissions.countDocuments({ status: view }),
  ]);
  return { items: await toRows(owner, rows as CommissionDoc[]), totalPages: Math.max(1, Math.ceil(total / size)) };
}

/** Still open, both ways. */
export async function openCommissions(owner: BusinessContext): Promise<{ payablePaise: number; receivablePaise: number }> {
  await connectDb();
  const rows = (await scoped(Commission, owner).find({ status: "due" })) as CommissionDoc[];
  const total = (direction: CommissionDirection) => sum(rows.filter((r) => r.direction === direction).map((r) => r.amountPaise!));
  return { payablePaise: total("payable"), receivablePaise: total("receivable") };
}

/** Everything, for the export; void ones included and marked. */
export async function allCommissions(owner: BusinessContext): Promise<CommissionRow[]> {
  await connectDb();
  return toRows(owner, (await scoped(Commission, owner).find().sort({ createdAt: 1, _id: 1 })) as CommissionDoc[]);
}
