import { Types } from "mongoose";
import { limits } from "@/config/limits";
import { countsInPeriod, isCancelled, type VendorMoney, vendorCost, vendorPaid } from "@/core/finance";
import type { PaymentMethod } from "@/core/payment-methods";
import type { ServiceKey } from "@/core/service-types";
import { type AssignmentStatus, isOpenAssignment } from "@/core/workflow";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { escapeRegExp } from "@/lib/sanitize";
import { VendorAssignment, type VendorAssignmentDoc } from "@/modules/assignments/model";
import { Booking, type BookingDoc } from "@/modules/bookings/model";
import { type Text2, text2 } from "@/modules/catalog/dto";
import { Vendor } from "@/modules/vendors/model";
import type { VendorMoneyType, VendorPaymentKind } from "./constants";
import { VendorPayment, type VendorPaymentDoc } from "./model";

const toMoney = (r: VendorPaymentDoc): VendorMoney => ({ type: r.type, status: r.status, amountPaise: r.amountPaise!, date: r.date });

/** The rows as core/finance reads them, by assignment. Every sum of vendor money starts here. */
export async function vendorMoney(ctx: BusinessContext, bookingIds: Types.ObjectId[]): Promise<Map<string, VendorMoney[]>> {
  const rows = (await scoped(VendorPayment, ctx).find({ bookingId: { $in: bookingIds } })) as VendorPaymentDoc[];
  const result = new Map<string, VendorMoney[]>();
  for (const r of rows) {
    const id = r.assignmentId.toHexString();
    result.set(id, [...(result.get(id) ?? []), toMoney(r)]);
  }
  return result;
}

/** Money that moved in the period, for cash flow. */
export async function vendorPaymentsIn(ctx: BusinessContext, period: { from: string | null; to: string | null }): Promise<VendorMoney[]> {
  await connectDb();
  const day = { ...(period.from ? { $gte: period.from } : {}), ...(period.to ? { $lte: period.to } : {}) };
  const rows = await scoped(VendorPayment, ctx).find({ status: "recorded", ...(Object.keys(day).length > 0 ? { date: day } : {}) });
  return (rows as VendorPaymentDoc[]).map(toMoney);
}

/** One payment as both sides may see it. The owner's notes are added only for the owner. */
export interface VendorPaymentRow {
  id: string;
  number: string;
  type: VendorMoneyType;
  kind: VendorPaymentKind | null;
  amountPaise: number;
  date: string;
  method: PaymentMethod;
  reference: string | null;
}
const toRow = (r: VendorPaymentDoc): VendorPaymentRow => ({
  id: r._id.toHexString(),
  number: r.number,
  type: r.type,
  kind: r.kind ?? null,
  amountPaise: r.amountPaise!,
  date: r.date,
  method: r.method,
  reference: r.ref ?? null,
});

// --- Owner only ---

export interface OwnerVendorPaymentRow extends VendorPaymentRow {
  notes: string | null;
  status: "recorded" | "void";
  voidReason: string | null;
}
const toOwnerRow = (r: VendorPaymentDoc): OwnerVendorPaymentRow => ({
  ...toRow(r),
  notes: r.notes ?? null,
  status: r.status,
  voidReason: r.voidReason ?? null,
});

/** What one vendor costs on one booking, and what they have been paid. */
export interface VendorAccount {
  assignmentId: string;
  version: number;
  vendorName: string;
  serviceKeys: ServiceKey[];
  status: AssignmentStatus;
  /** the work was cancelled, so the owner says what the vendor keeps */
  fellThrough: boolean;
  agreedCostPaise: number;
  settledCostPaise: number | null;
  costPaise: number;
  paidPaise: number;
  /** below zero: the vendor holds more than their cost */
  duePaise: number;
  payments: OwnerVendorPaymentRow[];
}

const hasJob = (w: VendorAssignmentDoc) => w.agreedCostPaise !== null && w.agreedCostPaise !== undefined;

function accountOf(work: VendorAssignmentDoc, rows: VendorPaymentDoc[], bookingCancelled: boolean) {
  const money = {
    status: work.status,
    agreedCostPaise: work.agreedCostPaise ?? null,
    settledCostPaise: work.settledCostPaise ?? null,
    payments: rows.map(toMoney),
  };
  const costPaise = vendorCost(money, bookingCancelled) ?? 0;
  const paidPaise = vendorPaid(money);
  return { costPaise, paidPaise, duePaise: costPaise - paidPaise };
}

/** Vendors with an agreed cost on this booking, each with their payments. */
export async function listBookingVendorAccounts(owner: BusinessContext, booking: { id: string; status: BookingDoc["status"] }): Promise<VendorAccount[]> {
  await connectDb();
  const bookingId = new Types.ObjectId(booking.id);
  const [work, payments] = await Promise.all([
    scoped(VendorAssignment, owner).find({ bookingId }).sort({ requestedAt: 1, _id: 1 }),
    scoped(VendorPayment, owner).find({ bookingId }).sort({ date: 1, _id: 1 }),
  ]);
  const withJob = (work as VendorAssignmentDoc[]).filter(hasJob);
  const vendors = await scoped(Vendor, owner, { includeArchived: true }).find({ _id: { $in: withJob.map((w) => w.vendorId) } });
  const names = new Map(vendors.map((v) => [v._id.toHexString(), v.businessName]));
  const cancelled = isCancelled(booking.status);
  return withJob.map((w) => {
    const rows = (payments as VendorPaymentDoc[]).filter((p) => p.assignmentId.equals(w._id));
    return {
      assignmentId: w._id.toHexString(),
      version: w.version,
      vendorName: names.get(w.vendorId.toHexString()) ?? "",
      serviceKeys: w.serviceKeys,
      status: w.status,
      fellThrough: cancelled || (w.status !== "completed" && !isOpenAssignment(w.status)),
      agreedCostPaise: w.agreedCostPaise!,
      settledCostPaise: w.settledCostPaise ?? null,
      ...accountOf(w, rows, cancelled),
      payments: rows.map(toOwnerRow),
    };
  });
}

/** One vendor on one booking with money still open, either way. */
export interface OpenVendorAccount {
  assignmentId: string;
  vendorId: string;
  vendorName: string;
  bookingId: string;
  bookingNumber: string;
  eventDate: string | null;
  costPaise: number;
  paidPaise: number;
  duePaise: number;
}

/** What vendors still get. What one has to give back is not taken off what another one gets. */
export const vendorsStillGet = (accounts: readonly OpenVendorAccount[]): number => accounts.reduce((n, a) => n + Math.max(0, a.duePaise), 0);

/** Every vendor who still gets money, or has to give some back; the earliest event first. */
export async function openVendorAccounts(owner: BusinessContext): Promise<OpenVendorAccount[]> {
  await connectDb();
  const work = (await scoped(VendorAssignment, owner).find({ agreedCostPaise: { $ne: null } }).sort({ eventDate: 1, _id: 1 })) as VendorAssignmentDoc[];
  const [payments, bookings, vendors] = await Promise.all([
    scoped(VendorPayment, owner).find({ status: "recorded" }),
    scoped(Booking, owner).find({ _id: { $in: work.map((w) => w.bookingId) } }),
    scoped(Vendor, owner, { includeArchived: true }).find({ _id: { $in: work.map((w) => w.vendorId) } }),
  ]);
  const paidFor = new Map<string, VendorPaymentDoc[]>();
  for (const p of payments as VendorPaymentDoc[]) paidFor.set(p.assignmentId.toHexString(), [...(paidFor.get(p.assignmentId.toHexString()) ?? []), p]);
  const bookingOf = new Map((bookings as BookingDoc[]).map((b) => [b._id.toHexString(), b]));
  const names = new Map(vendors.map((v) => [v._id.toHexString(), v.businessName]));
  return work.flatMap((w) => {
    const booking = bookingOf.get(w.bookingId.toHexString());
    if (!booking) return [];
    const account = accountOf(w, paidFor.get(w._id.toHexString()) ?? [], isCancelled(booking.status));
    // Before the booking is confirmed the vendor has a price but no claim yet.
    const confirmed = countsInPeriod({ status: booking.status, eventDate: "" }, { from: null, to: null }, "projection");
    if (account.duePaise === 0 || (!confirmed && account.paidPaise === 0)) return [];
    return [
      {
        assignmentId: w._id.toHexString(),
        vendorId: w.vendorId.toHexString(),
        vendorName: names.get(w.vendorId.toHexString()) ?? "",
        bookingId: booking._id.toHexString(),
        bookingNumber: booking.bookingNumber ?? booking.enquiryNumber,
        eventDate: w.eventDate ?? null,
        ...account,
      },
    ];
  });
}

export interface VendorPaymentListRow extends OwnerVendorPaymentRow {
  bookingId: string;
  bookingNumber: string;
  vendorId: string;
  vendorName: string;
}

async function withNames(owner: BusinessContext, rows: VendorPaymentDoc[]): Promise<VendorPaymentListRow[]> {
  const [vendors, bookings] = await Promise.all([
    scoped(Vendor, owner, { includeArchived: true }).find({ _id: { $in: rows.map((r) => r.vendorId) } }),
    scoped(Booking, owner).find({ _id: { $in: rows.map((r) => r.bookingId) } }),
  ]);
  const names = new Map(vendors.map((v) => [v._id.toHexString(), v.businessName]));
  const numbers = new Map(bookings.map((b) => [b._id.toHexString(), b.bookingNumber ?? b.enquiryNumber]));
  return rows.map((r) => ({
    ...toOwnerRow(r),
    bookingId: r.bookingId.toHexString(),
    bookingNumber: numbers.get(r.bookingId.toHexString()) ?? "",
    vendorId: r.vendorId.toHexString(),
    vendorName: names.get(r.vendorId.toHexString()) ?? "",
  }));
}

export async function listVendorPayments(
  owner: BusinessContext,
  { q, vendorId, page, size = limits.pagination.defaultPageSize }: { q: string; vendorId?: string; page: number; size?: number },
): Promise<{ items: VendorPaymentListRow[]; totalPages: number }> {
  await connectDb();
  const text = q.trim();
  const where: Record<string, unknown> = vendorId ? { vendorId: new Types.ObjectId(vendorId) } : {};
  if (text) {
    const ends = new RegExp(`(^|-)${escapeRegExp(text.toUpperCase())}`);
    const [vendors, bookings] = await Promise.all([
      scoped(Vendor, owner, { includeArchived: true }).find({ businessNameLower: new RegExp(escapeRegExp(text.toLowerCase())) }).limit(200),
      scoped(Booking, owner).find({ bookingNumber: ends }).limit(200),
    ]);
    where.$or = [{ number: ends }, { vendorId: { $in: vendors.map((v) => v._id) } }, { bookingId: { $in: bookings.map((b) => b._id) } }];
  }
  const payments = scoped(VendorPayment, owner);
  const [rows, total] = await Promise.all([
    payments.find(where).sort({ date: -1, _id: -1 }).skip((page - 1) * size).limit(size),
    payments.countDocuments(where),
  ]);
  return { items: await withNames(owner, rows as VendorPaymentDoc[]), totalPages: Math.max(1, Math.ceil(total / size)) };
}

/** Every payment dated in the period, for the reports and the export. */
export async function allVendorPayments(owner: BusinessContext, period: { from: string | null; to: string | null }): Promise<VendorPaymentListRow[]> {
  await connectDb();
  const day = { ...(period.from ? { $gte: period.from } : {}), ...(period.to ? { $lte: period.to } : {}) };
  const rows = (await scoped(VendorPayment, owner).find(Object.keys(day).length > 0 ? { date: day } : {}).sort({ date: 1, _id: 1 })) as VendorPaymentDoc[];
  return withNames(owner, rows);
}

// --- For the vendor: only their own work and their own money (VEN-10) ---

export interface MyJobMoney {
  id: string;
  event: Text2;
  eventDate: string | null;
  cancelled: boolean;
  /** what we agreed to pay, or what they keep after a cancellation */
  agreedPaise: number;
  paidPaise: number;
  /** below zero: more was paid than agreed, or it has to come back */
  duePaise: number;
  payments: VendorPaymentRow[];
}

export interface MyMoney {
  agreedPaise: number;
  paidPaise: number;
  duePaise: number;
  jobs: MyJobMoney[];
}

export async function getMyMoney(self: BusinessContext & { vendorId: Types.ObjectId }): Promise<MyMoney> {
  await connectDb();
  const [work, payments] = await Promise.all([
    scoped(VendorAssignment, self).find({ vendorId: self.vendorId, agreedCostPaise: { $ne: null } }).sort({ eventDate: -1, _id: -1 }),
    scoped(VendorPayment, self).find({ vendorId: self.vendorId, status: "recorded" }).sort({ date: 1, _id: 1 }),
  ]);
  const bookings = (await scoped(Booking, self).find({ _id: { $in: work.map((w) => w.bookingId) } })) as BookingDoc[];
  const byId = new Map(bookings.map((b) => [b._id.toHexString(), b]));
  const jobs = (work as VendorAssignmentDoc[]).flatMap((w): MyJobMoney[] => {
    const booking = byId.get(w.bookingId.toHexString());
    if (!booking) return [];
    const rows = (payments as VendorPaymentDoc[]).filter((p) => p.assignmentId.equals(w._id));
    const account = accountOf(w, rows, isCancelled(booking.status));
    const fellThrough = isCancelled(booking.status) || (w.status !== "completed" && !isOpenAssignment(w.status));
    // Work that was cancelled before any money moved is not worth a line.
    if (fellThrough && rows.length === 0 && account.costPaise === 0) return [];
    return [
      {
        id: w._id.toHexString(),
        event: text2(booking.eventName),
        eventDate: w.eventDate ?? null,
        cancelled: fellThrough,
        agreedPaise: account.costPaise,
        paidPaise: account.paidPaise,
        duePaise: account.duePaise,
        payments: rows.map(toRow),
      },
    ];
  });
  const total = (of: (job: MyJobMoney) => number) => jobs.reduce((n, job) => n + of(job), 0);
  return { agreedPaise: total((j) => j.agreedPaise), paidPaise: total((j) => j.paidPaise), duePaise: total((j) => j.duePaise), jobs };
}
