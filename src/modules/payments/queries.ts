import { Types } from "mongoose";
import { limits } from "@/config/limits";
import type { CustomerMoney } from "@/core/finance";
import type { PaymentMethod } from "@/core/payment-methods";
import { connectDb } from "@/lib/db/mongoose";
import { personSearch } from "@/lib/db/person-search";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { escapeRegExp } from "@/lib/sanitize";
import { Booking } from "@/modules/bookings/model";
import { Customer } from "@/modules/customers/model";
import type { PaymentKind } from "./constants";
import { Payment, type PaymentDoc } from "./model";

/** The rows as core/finance reads them. Every sum of booking money starts here. */
export async function customerMoney(ctx: BusinessContext, bookingIds: Types.ObjectId[]): Promise<Map<string, CustomerMoney[]>> {
  const rows = await scoped(Payment, ctx).find({ bookingId: { $in: bookingIds } });
  const result = new Map<string, CustomerMoney[]>();
  for (const r of rows as PaymentDoc[]) {
    const common = { amountPaise: r.amountPaise!, date: r.date, status: r.status };
    const money: CustomerMoney = r.type === "refund" ? { ...common, type: "refund", refundKind: r.refundKind! } : { ...common, type: "payment" };
    const id = r.bookingId.toHexString();
    result.set(id, [...(result.get(id) ?? []), money]);
  }
  return result;
}

/** Owner only. */
export interface PaymentRow {
  id: string;
  bookingId: string;
  bookingNumber: string;
  customer: string;
  kind: PaymentKind | null;
  amountPaise: number;
  date: string;
  method: PaymentMethod;
  reference: string | null;
  notes: string | null;
  status: PaymentDoc["status"];
  receiptNumber: string | null;
  voidReason: string | null;
}

const toRow = (r: PaymentDoc, bookingNumber: string, customer: string): PaymentRow => ({
  id: r._id.toHexString(),
  bookingId: r.bookingId.toHexString(),
  bookingNumber,
  customer,
  kind: r.kind ?? null,
  amountPaise: r.amountPaise!,
  date: r.date,
  method: r.method,
  reference: r.upiRef ?? r.txnRef ?? null,
  notes: r.notes ?? null,
  status: r.status,
  receiptNumber: r.receiptNumber ?? null,
  voidReason: r.voidReason ?? null,
});

export async function listBookingPayments(owner: BusinessContext, bookingId: string): Promise<PaymentRow[]> {
  await connectDb();
  const rows = await scoped(Payment, owner).find({ bookingId: new Types.ObjectId(bookingId) }).sort({ date: 1, _id: 1 });
  return (rows as PaymentDoc[]).map((r) => toRow(r, "", ""));
}

export async function listPayments(
  owner: BusinessContext,
  { q, page, size = limits.pagination.defaultPageSize }: { q: string; page: number; size?: number },
): Promise<{ items: PaymentRow[]; totalPages: number }> {
  await connectDb();
  const text = q.trim();
  const where: Record<string, unknown> = {};
  if (text) {
    const ends = new RegExp(`(^|-)${escapeRegExp(text.toUpperCase())}`);
    const [people, bookings] = await Promise.all([
      scoped(Customer, owner, { includeArchived: true }).find(personSearch(text, "nameLower")).limit(200),
      scoped(Booking, owner).find({ bookingNumber: ends }).limit(200),
    ]);
    where.$or = [
      { receiptNumber: ends },
      { upiRefNormalized: normalReference(text) },
      { customerId: { $in: people.map((p) => p._id) } },
      { bookingId: { $in: bookings.map((b) => b._id) } },
    ];
  }
  const payments = scoped(Payment, owner);
  const [rows, total] = await Promise.all([
    payments.find(where).sort({ date: -1, _id: -1 }).skip((page - 1) * size).limit(size),
    payments.countDocuments(where),
  ]);
  const [bookings, people] = await Promise.all([
    scoped(Booking, owner).find({ _id: { $in: rows.map((r) => r.bookingId) } }),
    scoped(Customer, owner, { includeArchived: true }).find({ _id: { $in: rows.map((r) => r.customerId) } }),
  ]);
  const number = new Map(bookings.map((b) => [b._id.toHexString(), b.bookingNumber ?? b.enquiryNumber]));
  const name = new Map(people.map((p) => [p._id.toHexString(), p.name]));
  return {
    items: (rows as PaymentDoc[]).map((r) => toRow(r, number.get(r.bookingId.toHexString()) ?? "", name.get(r.customerId.toHexString()) ?? "")),
    totalPages: Math.max(1, Math.ceil(total / size)),
  };
}

export const normalReference = (text: string): string => text.toUpperCase().replace(/[^A-Z0-9]/g, "");
