import { Types } from "mongoose";
import { limits } from "@/config/limits";
import { bookingFigures, type CustomerMoney, feesTotal, isCancelled } from "@/core/finance";
import type { PaymentMethod } from "@/core/payment-methods";
import { localPhone } from "@/core/validation";
import { connectDb } from "@/lib/db/mongoose";
import { personSearch } from "@/lib/db/person-search";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { escapeRegExp } from "@/lib/sanitize";
import { Booking, type BookingDoc } from "@/modules/bookings/model";
import { Business } from "@/modules/business/model";
import { type Text2, text2 } from "@/modules/catalog/dto";
import { Customer } from "@/modules/customers/model";
import type { PaymentKind, PaymentStatus, PaymentView, RefundKind } from "./constants";
import { Payment, type PaymentDoc } from "./model";

const toMoney = (r: PaymentDoc): CustomerMoney => {
  const common = { amountPaise: r.amountPaise!, date: r.date, status: r.status };
  return r.type === "refund" ? { ...common, type: "refund", refundKind: r.refundKind! } : { ...common, type: "payment" };
};

/**
 * The customer's side of one booking. The owner's side (vendors, commissions, expenses) is left empty,
 * so this can also serve the customer panel and reminders: no cost is ever read for them (SEC-03).
 */
export function customerSide(booking: BookingDoc, payments: CustomerMoney[]) {
  const agreed = booking.agreedPricePaise ?? null;
  const f = bookingFigures({
    vendors: [],
    commissions: [],
    expensesPaise: 0,
    status: booking.status,
    eventDate: booking.eventDate ?? "",
    price: agreed === null ? null : { grossPaise: agreed + feesTotal(booking.fees), discountPaise: 0, taxPaise: 0 },
    cancellationChargePaise: booking.cancellation?.chargePaise ?? null,
    payments,
  });
  return {
    toPayPaise: f.agreedPaise - f.priceReductionPaise,
    reductionPaise: f.priceReductionPaise,
    receivedPaise: f.receivedPaise,
    refundedPaise: f.refundedPaise,
    /** below zero: we owe the customer */
    duePaise: f.customerOutstandingPaise,
  };
}

/** Money that moved in the period, for cash flow. */
export async function paymentsIn(ctx: BusinessContext, period: { from: string | null; to: string | null }): Promise<CustomerMoney[]> {
  await connectDb();
  const day = { ...(period.from ? { $gte: period.from } : {}), ...(period.to ? { $lte: period.to } : {}) };
  const rows = await scoped(Payment, ctx).find({ status: "verified", ...(Object.keys(day).length > 0 ? { date: day } : {}) });
  return (rows as PaymentDoc[]).map(toMoney);
}

/** The rows as core/finance reads them. Every sum of booking money starts here. */
export async function customerMoney(ctx: BusinessContext, bookingIds: Types.ObjectId[]): Promise<Map<string, CustomerMoney[]>> {
  const rows = await scoped(Payment, ctx).find({ bookingId: { $in: bookingIds } });
  const result = new Map<string, CustomerMoney[]>();
  for (const r of rows as PaymentDoc[]) {
    const id = r.bookingId.toHexString();
    result.set(id, [...(result.get(id) ?? []), toMoney(r)]);
  }
  return result;
}

/** Verified payments for tastings of one booking. */
export async function tastingPaid(ctx: BusinessContext, bookingId: Types.ObjectId): Promise<number> {
  const rows = await scoped(Payment, ctx).find({ bookingId, type: "payment", kind: "tasting", status: "verified" });
  return rows.reduce((n, r) => n + r.amountPaise!, 0);
}

/** Owner only. */
export interface PaymentRow {
  id: string;
  bookingId: string;
  bookingNumber: string;
  customer: string;
  version: number;
  type: "payment" | "refund";
  kind: PaymentKind | null;
  refundKind: RefundKind | null;
  submittedBy: "customer" | "owner";
  /** the customer's screenshot, through /api/photos */
  proof: string | null;
  /** why money went back, or why the owner did not accept the payment */
  reason: string | null;
  amountPaise: number;
  date: string;
  method: PaymentMethod;
  reference: string | null;
  notes: string | null;
  status: PaymentStatus;
  receiptNumber: string | null;
  voidReason: string | null;
}

const toRow = (r: PaymentDoc, bookingNumber: string, customer: string): PaymentRow => ({
  id: r._id.toHexString(),
  bookingId: r.bookingId.toHexString(),
  bookingNumber,
  customer,
  version: r.version,
  type: r.type,
  kind: r.kind ?? null,
  refundKind: r.refundKind ?? null,
  submittedBy: r.submittedBy,
  proof: r.proofAssetId ? `/api/photos/${r.proofAssetId.toHexString()}` : null,
  reason: r.reason ?? r.rejectReason ?? null,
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

/** Sent in by customers and not checked yet; a price reduction that lowers the price is not one of them. */
const WAITING = { type: "payment", status: "awaiting_verification" } as const;

export async function countWaitingPayments(owner: BusinessContext): Promise<number> {
  await connectDb();
  return scoped(Payment, owner).countDocuments({ ...WAITING });
}

export async function listPayments(
  owner: BusinessContext,
  { q, page, view = "all", size = limits.pagination.defaultPageSize }: { q: string; page: number; view?: Extract<PaymentView, "check" | "all">; size?: number },
): Promise<{ items: PaymentRow[]; totalPages: number }> {
  await connectDb();
  const text = q.trim();
  const where: Record<string, unknown> = view === "check" ? { ...WAITING } : {};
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
    payments.find(where).sort(view === "check" ? { createdAt: 1, _id: 1 } : { date: -1, _id: -1 }).skip((page - 1) * size).limit(size),
    payments.countDocuments(where),
  ]);
  return { items: await withNames(owner, rows as PaymentDoc[]), totalPages: Math.max(1, Math.ceil(total / size)) };
}

async function withNames(owner: BusinessContext, rows: PaymentDoc[]): Promise<PaymentRow[]> {
  const [bookings, people] = await Promise.all([
    scoped(Booking, owner).find({ _id: { $in: rows.map((r) => r.bookingId) } }),
    scoped(Customer, owner, { includeArchived: true }).find({ _id: { $in: rows.map((r) => r.customerId) } }),
  ]);
  const number = new Map(bookings.map((b) => [b._id.toHexString(), b.bookingNumber ?? b.enquiryNumber]));
  const name = new Map(people.map((p) => [p._id.toHexString(), p.name]));
  return rows.map((r) => toRow(r, number.get(r.bookingId.toHexString()) ?? "", name.get(r.customerId.toHexString()) ?? ""));
}

/** Everything dated in the period, oldest first, for the reports and the export. */
export async function allPayments(owner: BusinessContext, period: { from: string | null; to: string | null }): Promise<PaymentRow[]> {
  await connectDb();
  const day = { ...(period.from ? { $gte: period.from } : {}), ...(period.to ? { $lte: period.to } : {}) };
  const rows = await scoped(Payment, owner).find(Object.keys(day).length > 0 ? { date: day } : {}).sort({ date: 1, _id: 1 });
  return withNames(owner, rows as PaymentDoc[]);
}

// --- For the customer the booking belongs to (fields listed by hand, SEC-03) ---

export interface MyPayment {
  id: string;
  type: "payment" | "refund";
  kind: PaymentKind | null;
  refundKind: RefundKind | null;
  amountPaise: number;
  date: string;
  method: PaymentMethod;
  reference: string | null;
  status: Exclude<PaymentStatus, "void">;
  receiptNumber: string | null;
  proof: string | null;
  /** why we could not accept the payment, or why money went back */
  reason: string | null;
}

export interface MyMoney {
  /** the agreed price less reductions, or the charge of a cancelled booking */
  toPayPaise: number;
  /** part of that price: tastings that come on top of the bill */
  feesPaise: number;
  reductionPaise: number;
  receivedPaise: number;
  refundedPaise: number;
  /** below zero: we owe the customer */
  duePaise: number;
  /** sent in and not checked yet; not part of any total */
  waitingPaise: number;
  payments: MyPayment[];
}

/** Payments and refunds of one booking with where it stands. The caller has checked whose booking it is. */
export async function getMyMoney(customer: BusinessContext & { customerId: Types.ObjectId }, bookingId: string): Promise<MyMoney | null> {
  await connectDb();
  const id = new Types.ObjectId(bookingId);
  const booking = (await scoped(Booking, customer).findOne({ _id: id, customerId: customer.customerId })) as BookingDoc | null;
  if (!booking) return null;
  const cancelled = isCancelled(booking.status);
  const priced = (booking.agreedPricePaise ?? null) !== null;
  if (cancelled ? (booking.cancellation?.chargePaise ?? null) === null : !priced) return null;
  const rows = (await scoped(Payment, customer).find({ bookingId: id, customerId: customer.customerId }).sort({ date: 1, _id: 1 })) as PaymentDoc[];
  if (!priced && rows.length === 0) return null; // closed before any price or money
  return {
    ...customerSide(booking, rows.map(toMoney)),
    feesPaise: cancelled ? 0 : feesTotal(booking.fees),
    waitingPaise: rows.filter((r) => r.type === "payment" && r.status === "awaiting_verification").reduce((n, r) => n + r.amountPaise!, 0),
    payments: rows
      .filter((r) => r.status !== "void")
      .map((r) => ({
        id: r._id.toHexString(),
        type: r.type,
        kind: r.kind ?? null,
        refundKind: r.refundKind ?? null,
        amountPaise: r.amountPaise!,
        date: r.date,
        method: r.method,
        reference: r.upiRef ?? r.txnRef ?? null,
        status: r.status as MyPayment["status"],
        receiptNumber: r.receiptNumber ?? null,
        // A picture the owner added is for the owner; this one came from the customer.
        proof: r.proofAssetId && r.submittedBy === "customer" ? `/api/photos/${r.proofAssetId.toHexString()}` : null,
        reason: r.reason ?? r.rejectReason ?? null,
      })),
  };
}

/** A verified payment for its receipt (PAY-05): only for the owner, or for the customer who paid. */
export interface Receipt {
  number: string;
  amountPaise: number;
  date: string;
  method: PaymentMethod;
  reference: string | null;
  kind: PaymentKind | null;
  locale: "en" | "bn";
  customer: string;
  bookingNumber: string;
  event: Text2;
  eventDate: string | null;
  business: { name: Text2; phone: string; email: string; address: Text2 };
  /** tax is on, so the paper says that it is no tax invoice (D-039) */
  taxOn: boolean;
}

export async function getReceipt(reader: BusinessContext & { customerId?: Types.ObjectId }, id: Types.ObjectId): Promise<Receipt | null> {
  await connectDb();
  const row = (await scoped(Payment, reader).findOne({
    _id: id,
    type: "payment",
    status: "verified",
    ...(reader.customerId ? { customerId: reader.customerId } : {}),
  })) as PaymentDoc | null;
  if (!row?.receiptNumber) return null;
  const [booking, customer, business] = await Promise.all([
    scoped(Booking, reader).findById(row.bookingId),
    scoped(Customer, reader, { includeArchived: true }).findById(row.customerId),
    Business.findById(reader.businessId).lean(),
  ]);
  if (!booking || !business) return null;
  return {
    number: row.receiptNumber,
    amountPaise: row.amountPaise!,
    date: row.date,
    method: row.method,
    reference: row.upiRef ?? row.txnRef ?? null,
    kind: row.kind ?? null,
    locale: (customer?.locale ?? booking.locale) === "bn" ? "bn" : "en",
    customer: customer?.name ?? "",
    bookingNumber: booking.bookingNumber ?? booking.enquiryNumber,
    event: text2(booking.eventName),
    eventDate: booking.eventDate ?? null,
    business: { name: text2(business.name), phone: localPhone(business.phone ?? ""), email: business.email ?? "", address: text2(business.address) },
    taxOn: (booking.taxPaise ?? 0) > 0,
  };
}
export const normalReference = (text: string): string => text.toUpperCase().replace(/[^A-Z0-9]/g, "");
