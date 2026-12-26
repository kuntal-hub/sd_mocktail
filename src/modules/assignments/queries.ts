import { Types } from "mongoose";
import { limits } from "@/config/limits";
import type { CateringType } from "@/core/pricing";
import { type Average, averageOf } from "@/core/reviews";
import type { ServiceKey } from "@/core/service-types";
import type { DayClash } from "@/core/vendor-work";
import { localPhone, objectIdString } from "@/core/validation";
import {
  allowedAssignmentMoves,
  type AssignmentStatus,
  type BookingStatus,
  isAcceptedAssignment,
  isOpenAssignment,
} from "@/core/workflow";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { Booking, type BookingDoc } from "@/modules/bookings/model";
import { type Text2, text2 } from "@/modules/catalog/dto";
import { Customer } from "@/modules/customers/model";
import { listWishes } from "@/modules/enquiries/queries";
import { sellingByService } from "@/modules/quotations/queries";
import { QuotationRevision, type QuotationRevisionDoc } from "@/modules/quotations/model";
import { ratingsOfVendors } from "@/modules/reviews/vendor-ratings";
import { Vendor } from "@/modules/vendors/model";
import { findDayClashes, listVendorRates, type VendorRate } from "@/modules/vendors/queries";
import { REPORTABLE, type TrackerStep, workKey } from "./constants";
import { TrackerUpdate, type TrackerUpdateDoc, VendorAssignment, type VendorAssignmentDoc } from "./model";
import { standing } from "./tracker-queries";

const photoUrl = (id: Types.ObjectId) => `/api/photos/${id.toHexString()}`;

export interface WorkQuote {
  rev: number;
  amountPaise: number;
  breakdown: { label: string; amountPaise: number }[];
  notes: string;
  validUntil: string | null;
  submittedAt: string;
  status: "submitted" | "approved" | "declined" | "revision_requested";
  /** what the owner answered; the vendor was told the same */
  answer: string | null;
}

/** The vendor and the owner see the same rows, so this mapping is used for both. */
const toQuotes = (row: VendorAssignmentDoc): WorkQuote[] =>
  row.quotes
    .map((q) => ({
      rev: q.rev,
      amountPaise: q.amountPaise!,
      breakdown: q.breakdown.map((b) => ({ label: b.label, amountPaise: b.amountPaise! })),
      notes: q.notes,
      validUntil: q.validUntil ?? null,
      submittedAt: q.submittedAt.toISOString(),
      status: q.status,
      answer: q.ownerNote ?? null,
    }))
    .reverse();

export interface WorkUpdate {
  id: string;
  step: TrackerStep;
  note: string;
  photo: string | null;
  at: string;
}
const toUpdate = (u: TrackerUpdateDoc): WorkUpdate => ({
  id: u._id.toHexString(),
  step: u.step,
  note: u.note,
  photo: u.photoAssetId ? photoUrl(u.photoAssetId) : null,
  at: u.at.toISOString(),
});

export interface VendorRecordOfWork {
  /** jobs finished */
  completed: number;
  /** requests they said yes or no to */
  answered: number;
  accepted: number;
  /** what customers gave their services */
  rating: Average | null;
}

/**
 * How dependable a vendor is, from their own past work and what customers said about it. The owner sees
 * every rating; a vendor only those of approved reviews (`approvedOnly`).
 */
export async function pastWork(ctx: BusinessContext, vendorIds: Types.ObjectId[], approvedOnly = false): Promise<Map<string, VendorRecordOfWork>> {
  await connectDb();
  const rows = (await scoped(VendorAssignment, ctx).find({ vendorId: { $in: vendorIds }, respondedAt: { $ne: null } })) as VendorAssignmentDoc[];
  const ratings = await ratingsOfVendors(ctx, vendorIds, approvedOnly);
  const result = new Map<string, VendorRecordOfWork>(
    vendorIds.map((id) => [id.toHexString(), { completed: 0, answered: 0, accepted: 0, rating: averageOf(ratings.get(id.toHexString())!.map((r) => r.rating)) }]),
  );
  for (const row of rows) {
    const entry = result.get(row.vendorId.toHexString())!;
    entry.answered += 1;
    if (row.status !== "rejected") entry.accepted += 1;
    if (row.status === "completed") entry.completed += 1;
  }
  return result;
}

// --- Owner only: these hold costs and margins ---

export interface OwnerWork {
  id: string;
  version: number;
  vendorId: string;
  vendorName: string;
  vendorPhone: string;
  /** false: the owner writes down what they say */
  hasLogin: boolean;
  serviceKeys: ServiceKey[];
  status: AssignmentStatus;
  message: string;
  requestedAt: string;
  rejectReason: string | null;
  cancelReason: string | null;
  quotes: WorkQuote[];
  agreedCostPaise: number | null;
  /** what the customer pays for the same services; null while they have no price */
  sellingPaise: number | null;
  /** no price of its own, because it is inside the price of a package */
  inPackage: boolean;
  allowCustomerPhone: boolean;
  clash: DayClash["reason"] | null;
  past: VendorRecordOfWork;
  completedAt: string | null;
  completionApproved: boolean;
}

export async function listBookingWork(owner: BusinessContext, booking: { id: string; eventDate: string | null }): Promise<OwnerWork[]> {
  await connectDb();
  const rows = (await scoped(VendorAssignment, owner).find({ bookingId: new Types.ObjectId(booking.id) }).sort({ requestedAt: 1, _id: 1 })) as VendorAssignmentDoc[];
  if (rows.length === 0) return [];
  const vendorIds = [...new Map(rows.map((r) => [r.vendorId.toHexString(), r.vendorId])).values()];
  const [vendors, selling, past, clashes] = await Promise.all([
    scoped(Vendor, owner, { includeArchived: true }).find({ _id: { $in: vendorIds } }),
    sellingByService(owner, booking.id),
    pastWork(owner, vendorIds),
    Promise.all(rows.map((r) => (booking.eventDate && isOpenAssignment(r.status) ? findDayClashes(owner, r.vendorId, [booking.eventDate], r._id) : []))),
  ]);
  const byId = new Map(vendors.map((v) => [v._id.toHexString(), v]));
  return rows.map((r, i) => {
    const vendor = byId.get(r.vendorId.toHexString());
    const prices = r.serviceKeys.map((key) => selling.paise[key]);
    return {
      id: r._id.toHexString(),
      version: r.version,
      vendorId: r.vendorId.toHexString(),
      vendorName: vendor?.businessName ?? "",
      vendorPhone: vendor?.phone ?? "",
      hasLogin: Boolean(vendor?.userId),
      serviceKeys: r.serviceKeys,
      status: r.status,
      message: r.message,
      requestedAt: r.requestedAt.toISOString(),
      rejectReason: r.rejectReason ?? null,
      cancelReason: r.cancelReason ?? null,
      quotes: toQuotes(r),
      agreedCostPaise: r.agreedCostPaise ?? null,
      sellingPaise: prices.every((p) => p !== undefined) ? prices.reduce((n: number, p) => n + p!, 0) : null,
      inPackage: r.serviceKeys.some((key) => selling.inPackage.includes(key)),
      allowCustomerPhone: r.allowCustomerPhone,
      clash: clashes[i]?.[0]?.reason ?? null,
      past: past.get(r.vendorId.toHexString())!,
      completedAt: r.completedAt?.toISOString() ?? null,
      completionApproved: Boolean(r.completionApprovedAt),
    };
  });
}

/** Services of the booking that need a vendor and have none who took the job (WF-07). */
export function servicesWithoutVendor(services: readonly { key: string; name: string; fulfilment: string | null }[], work: readonly Pick<OwnerWork, "serviceKeys" | "status">[]) {
  return services.filter(
    (s) => s.fulfilment !== "in_house" && !work.some((w) => isAcceptedAssignment(w.status) && w.serviceKeys.includes(workKey(s.key))),
  );
}

export interface VendorCandidate {
  id: string;
  name: string;
  phone: string;
  hasLogin: boolean;
  serviceKeys: ServiceKey[];
  areas: string;
  /** null when either side has not named a zone */
  inZone: boolean | null;
  clash: DayClash["reason"] | null;
  past: VendorRecordOfWork;
  rates: Pick<VendorRate, "serviceKey" | "title" | "unit" | "ratePaise">[];
  /** the customer named them in the request (CMP-04) */
  wished: boolean;
}

/** Approved vendors who offer something this event needs. */
export async function findCandidates(
  owner: BusinessContext,
  booking: { enquiryId: string; eventDate: string | null; zoneId: string; services: readonly { key: string }[] },
): Promise<VendorCandidate[]> {
  await connectDb();
  const keys = [...new Set(booking.services.map((s) => workKey(s.key)))];
  const vendors = await scoped(Vendor, owner).find({ status: "approved", serviceKeys: { $in: keys } }).sort({ businessNameLower: 1 }).limit(limits.pagination.maxPageSize);
  const [past, wishes] = await Promise.all([pastWork(owner, vendors.map((v) => v._id)), listWishes(owner, booking.enquiryId)]);
  const found = await Promise.all(
    vendors.map(async (v): Promise<VendorCandidate> => {
      const [clashes, rates] = await Promise.all([
        booking.eventDate ? findDayClashes(owner, v._id, [booking.eventDate]) : [],
        listVendorRates(owner, v._id),
      ]);
      return {
        id: v._id.toHexString(),
        name: v.businessName,
        phone: v.phone,
        hasLogin: Boolean(v.userId),
        serviceKeys: v.serviceKeys.filter((k) => keys.includes(k)),
        areas: v.areaNotes,
        inZone: booking.zoneId && v.zoneIds.length > 0 ? v.zoneIds.some((z) => z.toHexString() === booking.zoneId) : null,
        clash: clashes[0]?.reason ?? null,
        past: past.get(v._id.toHexString())!,
        rates: rates
          .filter((r) => r.status === "approved" && keys.includes(r.serviceKey))
          .map(({ serviceKey, title, unit, ratePaise }) => ({ serviceKey, title, unit, ratePaise })),
        wished: wishes.some((w) => w.id === v._id.toHexString()),
      };
    }),
  );
  // The customer's wishes first; otherwise by name, as they were read.
  return [...found.filter((c) => c.wished), ...found.filter((c) => !c.wished)];
}

export const WORK_VIEWS = ["answers", "waiting", "coming", "done", "all"] as const;
export type WorkView = (typeof WORK_VIEWS)[number];
const VIEW_STATUSES: Record<Exclude<WorkView, "all">, AssignmentStatus[]> = {
  answers: ["quote_submitted"],
  waiting: ["requested", "accepted", "quote_declined"],
  coming: ["quote_approved", "assigned", "preparing", "in_progress"],
  done: ["completed", "rejected", "cancelled"],
};

export interface WorkRow {
  id: string;
  bookingId: string;
  bookingNumber: string;
  vendorName: string;
  serviceKeys: ServiceKey[];
  eventDate: string | null;
  status: AssignmentStatus;
  /** the agreed cost, or else the newest price they sent */
  costPaise: number | null;
}

export async function listWork(owner: BusinessContext, { view, page }: { view: WorkView; page: number }): Promise<{ items: WorkRow[]; totalPages: number }> {
  await connectDb();
  const size = limits.pagination.defaultPageSize;
  const where = view === "all" ? {} : { status: { $in: VIEW_STATUSES[view] } };
  const work = scoped(VendorAssignment, owner);
  const sort: Record<string, 1 | -1> = view === "coming" ? { eventDate: 1, _id: 1 } : { requestedAt: -1, _id: -1 };
  const [rows, total] = await Promise.all([work.find(where).sort(sort).skip((page - 1) * size).limit(size), work.countDocuments(where)]);
  const [vendors, bookings] = await Promise.all([
    scoped(Vendor, owner, { includeArchived: true }).find({ _id: { $in: rows.map((r) => r.vendorId) } }),
    scoped(Booking, owner).find({ _id: { $in: rows.map((r) => r.bookingId) } }),
  ]);
  const names = new Map(vendors.map((v) => [v._id.toHexString(), v.businessName]));
  const numbers = new Map(bookings.map((b) => [b._id.toHexString(), b.bookingNumber ?? b.enquiryNumber]));
  return {
    items: (rows as VendorAssignmentDoc[]).map((r) => ({
      id: r._id.toHexString(),
      bookingId: r.bookingId.toHexString(),
      bookingNumber: numbers.get(r.bookingId.toHexString()) ?? "",
      vendorName: names.get(r.vendorId.toHexString()) ?? "",
      serviceKeys: r.serviceKeys,
      eventDate: r.eventDate ?? null,
      status: r.status,
      costPaise: r.agreedCostPaise ?? r.quotes.at(-1)?.amountPaise ?? null,
    })),
    totalPages: Math.max(1, Math.ceil(total / size)),
  };
}

/** How many answers wait for the owner. */
export async function countWaitingQuotes(owner: BusinessContext): Promise<number> {
  await connectDb();
  return scoped(VendorAssignment, owner).countDocuments({ status: "quote_submitted", "quotes.status": "submitted" });
}

// --- For the vendor: fields listed by hand. No selling price, no margin, no other vendor (SEC-03, VEN-08) ---

type Self = BusinessContext & { vendorId: Types.ObjectId };
const CONFIRMED: ReadonlySet<BookingStatus> = new Set(["CONFIRMED", "VENDOR_ASSIGNED", "PREPARATION", "IN_PROGRESS"]);

export interface MyWorkRow {
  id: string;
  event: Text2;
  eventDate: string | null;
  place: string;
  serviceKeys: ServiceKey[];
  status: AssignmentStatus;
  /** the vendor has to do something */
  yourTurn: boolean;
}

const yourTurn = (r: VendorAssignmentDoc): boolean =>
  r.status === "requested" || r.status === "accepted" || (r.status === "quote_submitted" && r.quotes.at(-1)?.status === "revision_requested");

export async function listMyWork(self: Self): Promise<{ open: MyWorkRow[]; past: MyWorkRow[] }> {
  await connectDb();
  const rows = (await scoped(VendorAssignment, self).find({ vendorId: self.vendorId }).sort({ requestedAt: -1 }).limit(limits.pagination.maxPageSize)) as VendorAssignmentDoc[];
  const bookings = await scoped(Booking, self).find({ _id: { $in: rows.map((r) => r.bookingId) } });
  const byId = new Map(bookings.map((b) => [b._id.toHexString(), b]));
  const items = rows.flatMap((r): MyWorkRow[] => {
    const b = byId.get(r.bookingId.toHexString());
    if (!b) return [];
    return [
      {
        id: r._id.toHexString(),
        event: text2(b.eventName),
        eventDate: b.eventDate ?? null,
        place: b.place,
        serviceKeys: r.serviceKeys,
        status: r.status,
        yourTurn: yourTurn(r),
      },
    ];
  });
  const open = items
    .filter((i) => isOpenAssignment(i.status))
    .sort((a, b) => Number(b.yourTurn) - Number(a.yourTurn) || (a.eventDate ?? "9").localeCompare(b.eventDate ?? "9"));
  return { open, past: items.filter((i) => !isOpenAssignment(i.status)) };
}

export interface MyWork extends MyWorkRow {
  version: number;
  startTime: string | null;
  endTime: string | null;
  guests: number | null;
  message: string;
  customer: string;
  /** only after the booking is confirmed, and only if the owner allows it (VEN-08) */
  customerPhone: string | null;
  menu: Text2[][];
  cateringType: CateringType | null;
  quotes: WorkQuote[];
  agreedCostPaise: number | null;
  rejectReason: string | null;
  cancelReason: string | null;
  canAnswer: boolean;
  canQuote: boolean;
  next: "preparing" | "in_progress" | "completed" | null;
  canReport: boolean;
  updates: WorkUpdate[];
}

/** One piece of work, only for the vendor it belongs to: anyone else gets null (SEC-02). */
export async function getMyWork(self: Self, id: string): Promise<MyWork | null> {
  if (!objectIdString.safeParse(id).success) return null;
  await connectDb();
  const r = (await scoped(VendorAssignment, self).findOne({ _id: new Types.ObjectId(id), vendorId: self.vendorId })) as VendorAssignmentDoc | null;
  const b = r && ((await scoped(Booking, self).findById(r.bookingId)) as BookingDoc | null);
  if (!r || !b) return null;
  const cooks = r.serviceKeys.some((k) => k === "catering" || k === "hospitality-staff");
  const [customer, updates, revision] = await Promise.all([
    scoped(Customer, self, { includeArchived: true }).findById(b.customerId),
    scoped(TrackerUpdate, self).find({ assignmentId: r._id }).sort({ at: 1, _id: 1 }),
    cooks
      ? scoped(QuotationRevision, self)
          .findOne({ bookingId: b._id, status: { $in: ["sent", "accepted"] } })
          .sort({ revisionNo: -1 })
      : null,
  ]);
  const document = (revision as QuotationRevisionDoc | null)?.document ?? null;
  const live = CONFIRMED.has(b.status);
  const next = allowedAssignmentMoves(r.status, "vendor").find((to) => to === "preparing" || to === "in_progress" || to === "completed");
  return {
    id,
    version: r.version,
    event: text2(b.eventName),
    eventDate: b.eventDate ?? null,
    startTime: b.startTime ?? null,
    endTime: b.endTime ?? null,
    place: b.place,
    guests: b.guestCount ?? null,
    serviceKeys: r.serviceKeys,
    status: r.status,
    yourTurn: yourTurn(r),
    message: r.message,
    customer: (customer?.name ?? "").trim().split(/\s+/)[0] ?? "",
    customerPhone: live && r.allowCustomerPhone && isAcceptedAssignment(r.status) && customer?.phone ? localPhone(customer.phone) : null,
    menu: document?.menu ?? [],
    cateringType: document?.catering?.type ?? null,
    quotes: toQuotes(r),
    agreedCostPaise: r.agreedCostPaise ?? null,
    rejectReason: r.rejectReason ?? null,
    cancelReason: r.cancelReason ?? null,
    canAnswer: r.status === "requested",
    canQuote: ["accepted", "quote_submitted", "quote_declined"].includes(r.status) && !["COMPLETED", "CANCELLED", "REFUND_PENDING", "REFUNDED"].includes(b.status),
    next: (live ? (next as MyWork["next"]) : null) ?? null,
    canReport: live && REPORTABLE.has(r.status),
    updates: standing(updates as TrackerUpdateDoc[]).map(toUpdate),
  };
}

/** Real numbers for the vendor's home page (VEN-10). */
export async function getWorkFigures(self: Self) {
  const [{ open }, past] = await Promise.all([listMyWork(self), pastWork(self, [self.vendorId], true)]);
  return { waiting: open.filter((w) => w.yourTurn).length, coming: open.filter((w) => isAcceptedAssignment(w.status)), ...past.get(self.vendorId.toHexString())! };
}
