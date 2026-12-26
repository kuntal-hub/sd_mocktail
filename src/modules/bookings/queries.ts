import { Types } from "mongoose";
import { limits } from "@/config/limits";
import { addDays, formatDate, toLocalDate } from "@/core/dates";
import { sum } from "@/core/money";
import { objectIdString } from "@/core/validation";
import {
  BOOKING_STATUS_LABELS,
  type BookingActor,
  type BookingStatus,
  type CustomerStep,
  customerStep,
  customerTimeline,
} from "@/core/workflow";
import { connectDb } from "@/lib/db/mongoose";
import { personSearch } from "@/lib/db/person-search";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { escapeRegExp } from "@/lib/sanitize";
import type { TrackerStep } from "@/modules/assignments/constants";
import { TrackerUpdate, type TrackerUpdateDoc } from "@/modules/assignments/model";
import { isEventDay, standing } from "@/modules/assignments/tracker-queries";
import { type Text2, text2 } from "@/modules/catalog/dto";
import { EventType, Service, ServiceCategory } from "@/modules/catalog/model";
import { Customer } from "@/modules/customers/model";
import { Payment } from "@/modules/payments/model";
import { ServiceZone } from "@/modules/pricing/model";
import { findPeople } from "@/modules/users/queries";
import { CANCEL_REQUESTS, CHANGEABLE, type ChangeKind } from "./constants";
import { Booking, type BookingDoc, ChangeRequest, StatusHistory } from "./model";

const validId = (id: string) => objectIdString.safeParse(id).success;

// --- Owner only ---

/** Where each enquiry's booking case stands now. */
export async function findCaseStatuses(
  ctx: BusinessContext,
  enquiryIds: Types.ObjectId[],
): Promise<Map<string, { bookingId: string; status: BookingStatus; unread: boolean }>> {
  if (enquiryIds.length === 0) return new Map();
  await connectDb();
  const rows = await scoped(Booking, ctx).find({ enquiryId: { $in: enquiryIds } });
  return new Map(rows.map((r) => [r.enquiryId.toHexString(), { bookingId: r._id.toHexString(), status: r.status, unread: r.ownerUnread }]));
}

/** What the owner may choose for a case: current event types, categories, services and zones. */
export async function findCaseChoices(ctx: BusinessContext) {
  await connectDb();
  const [eventTypes, categories, services, zones] = await Promise.all([
    scoped(EventType, ctx).find({ active: true }).sort({ order: 1, _id: 1 }),
    scoped(ServiceCategory, ctx).find({ active: true, parentId: null }).sort({ order: 1, _id: 1 }),
    scoped(Service, ctx).find({ status: "active" }).sort({ order: 1, _id: 1 }),
    scoped(ServiceZone, ctx).find({ active: true }).sort({ order: 1, _id: 1 }),
  ]);
  return {
    eventTypes: eventTypes.map((e) => ({ id: e._id.toHexString(), slug: e.slug, name: text2(e.name) })),
    categories: categories.map((c) => ({ id: c._id.toHexString(), slug: c.slug, name: text2(c.name) })),
    services: services.map((s) => ({
      id: s._id.toHexString(),
      categoryId: s.categoryId.toHexString(),
      name: text2(s.name),
      fulfilment: s.fulfilment,
    })),
    zones: zones.map((z) => ({ id: z._id.toHexString(), slug: z.slug, name: text2(z.name) })),
  };
}
export type CaseChoices = Awaited<ReturnType<typeof findCaseChoices>>;

export const CASE_VIEWS = ["upcoming", "week", "advance", "open", "completed", "closed", "booked", "all"] as const;
export type CaseView = (typeof CASE_VIEWS)[number];

const VIEW_STATUSES: Record<Exclude<CaseView, "week" | "booked" | "all">, BookingStatus[]> = {
  upcoming: ["CONFIRMED", "VENDOR_ASSIGNED", "PREPARATION", "IN_PROGRESS"],
  advance: ["AWAITING_ADVANCE"],
  open: [
    "ENQUIRY_SUBMITTED",
    "UNDER_REVIEW",
    "VENDOR_QUOTE_REQUESTED",
    "VENDOR_QUOTE_RECEIVED",
    "QUOTATION_PREPARED",
    "QUOTATION_SENT",
    "NEGOTIATION",
  ],
  completed: ["COMPLETED"],
  closed: ["CANCELLED", "REFUND_PENDING", "REFUNDED"],
};

/** What a list shows. The dashboard counts with the same condition, so its numbers match the lists. */
function caseFilter(view: CaseView): Record<string, unknown> {
  if (view === "all") return {};
  if (view === "booked") return { agreedPricePaise: { $ne: null } };
  if (view === "week") {
    const today = toLocalDate();
    return { status: { $in: VIEW_STATUSES.upcoming }, eventDate: { $gte: today, $lte: addDays(today, 6) } };
  }
  return { status: { $in: VIEW_STATUSES[view] } };
}

/** Real numbers for the dashboard (ADM-01): new requests, and how many each list holds. */
export async function countCases(owner: BusinessContext): Promise<Record<CaseView | "fresh", number>> {
  await connectDb();
  const cases = scoped(Booking, owner);
  const [fresh, ...counts] = await Promise.all([
    cases.countDocuments({ status: "ENQUIRY_SUBMITTED" }),
    ...CASE_VIEWS.map((view) => cases.countDocuments(caseFilter(view))),
  ]);
  return { fresh, ...(Object.fromEntries(CASE_VIEWS.map((view, i) => [view, counts[i]!])) as Record<CaseView, number>) };
}

export interface CaseRow {
  id: string;
  number: string;
  customer: string;
  event: string;
  eventDate: string | null;
  guests: number | null;
  status: BookingStatus;
  statusLabel: string;
  agreedPaise: number | null;
  /** the customer asked to cancel and waits for an answer */
  cancellationAsked: boolean;
}

export async function listCases(
  ctx: BusinessContext,
  { q, view, page, size = limits.pagination.defaultPageSize }: { q: string; view: CaseView; page: number; size?: number },
): Promise<{ items: CaseRow[]; total: number; totalPages: number }> {
  await connectDb();
  const where = caseFilter(view);
  const text = q.trim();
  if (text) {
    const people = await scoped(Customer, ctx).find(personSearch(text, "nameLower")).limit(200);
    const number = new RegExp(`(^|-)${escapeRegExp(text.toUpperCase())}`);
    where.$or = [{ bookingNumber: number }, { enquiryNumber: number }, { customerId: { $in: people.map((p) => p._id) } }];
  }
  const cases = scoped(Booking, ctx);
  // What comes next stands first; what is over, newest first.
  const sort: Record<string, 1 | -1> = view === "upcoming" || view === "week" || view === "advance" ? { eventDate: 1, _id: 1 } : { createdAt: -1, _id: -1 };
  const [rows, total] = await Promise.all([
    cases.find(where).sort(sort).skip((page - 1) * size).limit(size),
    cases.countDocuments(where),
  ]);
  const names = await customerNames(ctx, rows.map((r) => r.customerId));
  return { items: rows.map((r) => toCaseRow(r as BookingDoc, names)), total, totalPages: Math.max(1, Math.ceil(total / size)) };
}

const toCaseRow = (r: BookingDoc, names: Map<string, string>): CaseRow => ({
  id: r._id.toHexString(),
  number: r.bookingNumber ?? r.enquiryNumber,
  customer: names.get(r.customerId.toHexString()) ?? "",
  event: r.eventName?.en || "Event",
  eventDate: r.eventDate ?? null,
  guests: r.guestCount ?? null,
  status: r.status,
  statusLabel: BOOKING_STATUS_LABELS[r.status],
  agreedPaise: r.agreedPricePaise ?? null,
  cancellationAsked: r.cancellation?.status === "requested",
});

export async function customerNames(ctx: BusinessContext, ids: Types.ObjectId[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const rows = await scoped(Customer, ctx, { includeArchived: true }).find({ _id: { $in: ids } });
  return new Map(rows.map((c) => [c._id.toHexString(), c.name]));
}

export interface HistoryEntry {
  id: string;
  to: BookingStatus;
  label: string;
  at: string;
  actor: BookingActor;
  person: string | null;
  note: string | null;
  isCorrection: boolean;
}

/** Everything the owner sees about one case itself. Quotations, vendors and payments have their own queries. */
export interface CaseRecord {
  id: string;
  version: number;
  number: string;
  enquiryId: string;
  enquiryNumber: string;
  locale: "en" | "bn";
  status: BookingStatus;
  statusLabel: string;
  customer: { id: string; name: string; phone: string; email: string; registered: boolean };
  eventTypeId: string;
  eventName: string;
  eventDate: string | null;
  startTime: string | null;
  endTime: string | null;
  place: string;
  guestCount: number | null;
  zoneId: string;
  services: { key: string; categoryId: string; serviceId: string; name: string; fulfilment: "in_house" | "vendor" | null }[];
  agreedPaise: number | null;
  advanceRequiredPaise: number | null;
  cancellation: {
    status: "requested" | "approved" | "declined";
    requestedBy: "customer" | "owner";
    requestedAt: string;
    reason: string;
    chargePaise: number | null;
    note: string | null;
  } | null;
  ownerNotes: string;
  completedAt: string | null;
  history: HistoryEntry[];
}

export async function getCase(owner: BusinessContext, id: string): Promise<CaseRecord | null> {
  if (!validId(id)) return null;
  await connectDb();
  const b = (await scoped(Booking, owner).findById(id)) as BookingDoc | null;
  if (!b) return null;
  const [customer, history] = await Promise.all([
    scoped(Customer, owner, { includeArchived: true }).findById(b.customerId),
    StatusHistory.find({ bookingId: b._id, businessId: owner.businessId }).sort({ at: 1, _id: 1 }).lean(),
  ]);
  const people = await findPeople(owner, history.flatMap((h) => h.actorUserId ?? []));
  return {
    id,
    version: b.version,
    number: b.bookingNumber ?? b.enquiryNumber,
    enquiryId: b.enquiryId.toHexString(),
    enquiryNumber: b.enquiryNumber,
    locale: b.locale,
    status: b.status,
    statusLabel: BOOKING_STATUS_LABELS[b.status],
    customer: {
      id: b.customerId.toHexString(),
      name: customer?.name ?? "",
      phone: customer?.phone ?? "",
      email: customer?.email ?? "",
      registered: Boolean(customer?.userId),
    },
    eventTypeId: b.eventTypeId?.toHexString() ?? "",
    eventName: b.eventName?.en || "Event",
    eventDate: b.eventDate ?? null,
    startTime: b.startTime ?? null,
    endTime: b.endTime ?? null,
    place: b.place,
    guestCount: b.guestCount ?? null,
    zoneId: b.zoneId?.toHexString() ?? "",
    services: b.services.map((s) => ({
      key: s.key,
      categoryId: s.categoryId.toHexString(),
      serviceId: s.serviceId?.toHexString() ?? "",
      name: s.name?.en ?? s.key,
      fulfilment: s.fulfilment ?? null,
    })),
    agreedPaise: b.agreedPricePaise ?? null,
    advanceRequiredPaise: b.advanceRequiredPaise ?? null,
    cancellation: b.cancellation
      ? {
          status: b.cancellation.status,
          requestedBy: b.cancellation.requestedBy,
          requestedAt: b.cancellation.requestedAt.toISOString(),
          reason: b.cancellation.reason,
          chargePaise: b.cancellation.chargePaise ?? null,
          note: b.cancellation.note ?? null,
        }
      : null,
    ownerNotes: b.ownerNotes ?? "",
    completedAt: b.completedAt?.toISOString() ?? null,
    history: history.map((h) => ({
      id: h._id.toHexString(),
      to: h.to,
      label: BOOKING_STATUS_LABELS[h.to],
      at: h.at.toISOString(),
      actor: h.actorRole,
      person: (h.actorUserId && people.get(h.actorUserId.toHexString())) || null,
      note: h.note ?? null,
      isCorrection: h.isCorrection,
    })),
  };
}

export interface ChangeRow {
  id: string;
  kind: ChangeKind;
  guests: number | null;
  note: string;
  status: "open" | "quoted" | "accepted" | "declined";
  answer: string | null;
  at: string;
}

/** Also for the customer: the page has checked whose booking it is, and nothing here is private to the owner. */
export async function listChanges(ctx: BusinessContext, bookingId: string): Promise<ChangeRow[]> {
  await connectDb();
  const rows = await scoped(ChangeRequest, ctx).find({ bookingId: new Types.ObjectId(bookingId) }).sort({ createdAt: -1 }).limit(50);
  return rows.map((r) => ({
    id: r._id.toHexString(),
    kind: r.kind as ChangeKind,
    guests: r.guests ?? null,
    note: r.note,
    status: r.status as ChangeRow["status"],
    answer: r.answer ?? null,
    at: r.createdAt.toISOString(),
  }));
}

// --- For the customer the booking belongs to (DTOs with fields listed by hand, SEC-03) ---

export interface MyBookingRow {
  id: string;
  number: string;
  event: Text2;
  eventDate: string | null;
  place: string;
  step: CustomerStep;
}

export interface MyBooking extends MyBookingRow {
  guests: number | null;
  startTime: string | null;
  endTime: string | null;
  services: Text2[];
  sentAt: string;
  timeline: { step: CustomerStep; state: "done" | "current" | "upcoming"; at: string | null }[];
  agreedPaise: number | null;
  advanceRequiredPaise: number | null;
  /** the parts of a cancellation the customer may read */
  cancellation: { status: "requested" | "approved" | "declined"; chargePaise: number | null; note: string | null } | null;
  /** verified payments */
  receivedPaise: number;
  /** what happened on the day, as steps only: a vendor's own words and photos are for the owner */
  progress: { step: TrackerStep; at: string }[];
  /** today is the day, so the tracker is worth opening */
  eventDay: boolean;
  canAskForChange: boolean;
  canAskToCancel: boolean;
}

const toMyRow = (b: BookingDoc): MyBookingRow => ({
  id: b._id.toHexString(),
  number: b.bookingNumber ?? b.enquiryNumber,
  event: text2(b.eventName),
  eventDate: b.eventDate ?? null,
  place: b.place,
  step: customerStep(b.status) ?? "received",
});

export async function listMyBookings(customer: BusinessContext & { customerId: Types.ObjectId }): Promise<MyBookingRow[]> {
  await connectDb();
  const rows = await scoped(Booking, customer)
    .find({ customerId: customer.customerId, status: { $ne: "DRAFT" } })
    .sort({ createdAt: -1, _id: -1 })
    .limit(limits.pagination.maxPageSize);
  return rows.map((b) => toMyRow(b as BookingDoc));
}

/** One booking, only for its own customer: anyone else gets null, as if it did not exist (SEC-02). */
export async function getMyBooking(customer: BusinessContext & { customerId: Types.ObjectId }, id: string): Promise<MyBooking | null> {
  if (!validId(id)) return null;
  await connectDb();
  const b = (await scoped(Booking, customer).findOne({ _id: new Types.ObjectId(id), customerId: customer.customerId })) as BookingDoc | null;
  if (!b || b.status === "DRAFT") return null;
  const [history, payments, reports] = await Promise.all([
    StatusHistory.find({ bookingId: b._id, businessId: customer.businessId }).sort({ at: 1, _id: 1 }).lean(),
    scoped(Payment, customer).find({ bookingId: b._id, type: "payment", status: "verified" }),
    scoped(TrackerUpdate, customer)
      .find({ bookingId: b._id, step: { $nin: ["progress_note", "event_completed"] } })
      .sort({ at: 1, _id: 1 }),
  ]);
  const updates = standing(reports as TrackerUpdateDoc[]);
  return {
    ...toMyRow(b),
    guests: b.guestCount ?? null,
    startTime: b.startTime ?? null,
    endTime: b.endTime ?? null,
    services: b.services.map((s) => text2(s.name)),
    sentAt: (history[0]?.at ?? b.createdAt).toISOString(),
    timeline: customerTimeline(b.status, history).map((t) => ({ ...t, at: t.at?.toISOString() ?? null })),
    agreedPaise: b.agreedPricePaise ?? null,
    advanceRequiredPaise: b.advanceRequiredPaise ?? null,
    cancellation: b.cancellation
      ? { status: b.cancellation.status, chargePaise: b.cancellation.chargePaise ?? null, note: b.cancellation.note ?? null }
      : null,
    receivedPaise: sum(payments.map((p) => p.amountPaise!)),
    // Two vendors who arrive are one step for the customer.
    progress: updates.filter((u, i) => updates.findIndex((x) => x.step === u.step) === i).map((u) => ({ step: u.step, at: u.at.toISOString() })),
    eventDay: isEventDay(b),
    canAskForChange: CHANGEABLE.has(b.status) && b.cancellation?.status !== "requested",
    canAskToCancel: CANCEL_REQUESTS.has(b.status) && b.cancellation?.status !== "requested",
  };
}

/** Booking numbers by id; the request number until there is one. */
export async function bookingNumbers(ctx: BusinessContext, ids: Types.ObjectId[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const rows = (await scoped(Booking, ctx).find({ _id: { $in: ids } })) as BookingDoc[];
  return new Map(rows.map((b) => [b._id.toHexString(), b.bookingNumber ?? b.enquiryNumber]));
}

/** Bookings with an accepted price, newest event first, to choose one from. `chosen` is always in the list. */
export async function bookingChoices(owner: BusinessContext, chosen?: string): Promise<{ id: string; label: string }[]> {
  await connectDb();
  const priced = { agreedPricePaise: { $ne: null } };
  const rows = (await scoped(Booking, owner).find(priced).sort({ eventDate: -1, _id: -1 }).limit(200)) as BookingDoc[];
  if (chosen && Types.ObjectId.isValid(chosen) && !rows.some((b) => b._id.equals(chosen))) {
    const row = (await scoped(Booking, owner).findById(chosen)) as BookingDoc | null;
    if (row) rows.unshift(row);
  }
  const names = await customerNames(owner, rows.map((b) => b.customerId));
  return rows.map((b) => ({
    id: b._id.toHexString(),
    label: [b.bookingNumber ?? b.enquiryNumber, names.get(b.customerId.toHexString()), b.eventDate ? formatDate(b.eventDate, "en") : null].filter(Boolean).join(", "),
  }));
}
