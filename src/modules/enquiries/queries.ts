import { limits } from "@/config/limits";
import { localPhone } from "@/core/validation";
import { BOOKING_STATUS_LABELS, type BookingStatus } from "@/core/workflow";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { findCaseStatuses } from "@/modules/bookings/queries";
import type { Types } from "mongoose";
import { Vendor } from "@/modules/vendors/model";
import { ContactMessage, Enquiry } from "./model";
import type { RequestedPlan } from "./requested-plan";

/* Owner only. */

export interface EnquiryRow {
  id: string;
  number: string;
  name: string;
  phone: string;
  event: string;
  eventDate: string | null;
  guests: number;
  place: string;
  submittedAt: string;
  bookingId: string | null;
  status: { key: BookingStatus; label: string } | null;
  /** the owner has not opened it yet */
  unread: boolean;
}

function caseOf(cases: Awaited<ReturnType<typeof findCaseStatuses>>, enquiryId: string): Pick<EnquiryRow, "bookingId" | "status" | "unread"> {
  const found = cases.get(enquiryId);
  if (!found) return { bookingId: null, status: null, unread: false };
  return { bookingId: found.bookingId, status: { key: found.status, label: BOOKING_STATUS_LABELS[found.status] }, unread: found.unread };
}

const PAGE = limits.pagination.defaultPageSize;
const pages = (total: number) => Math.max(1, Math.ceil(total / PAGE));

export async function countEnquiries(ctx: BusinessContext): Promise<number> {
  await connectDb();
  return scoped(Enquiry, ctx).countDocuments();
}

export async function listEnquiries(ctx: BusinessContext, page: number): Promise<{ items: EnquiryRow[]; total: number; totalPages: number }> {
  await connectDb();
  const [rows, total] = await Promise.all([
    scoped(Enquiry, ctx).find().sort({ submittedAt: -1 }).skip((page - 1) * PAGE).limit(PAGE),
    scoped(Enquiry, ctx).countDocuments(),
  ]);
  const statuses = await findCaseStatuses(ctx, rows.map((r) => r._id));
  return {
    total,
    totalPages: pages(total),
    items: rows.map((r) => {
      return {
        id: r._id.toHexString(),
        number: r.enquiryNumber,
        name: r.contact?.name ?? "",
        phone: localPhone(r.contact?.phone ?? ""),
        event: r.request?.eventType.name?.en ?? "",
        eventDate: r.request?.eventDate ?? null,
        guests: r.request?.guestCount ?? 0,
        place: r.request?.place ?? "",
        submittedAt: r.submittedAt.toISOString(),
        ...caseOf(statuses, r._id.toHexString()),
      };
    }),
  };
}

export interface EnquiryRecord extends EnquiryRow {
  email: string;
  phoneE164: string;
  customerId: string;
  locale: "en" | "bn";
  categories: string[];
  service: string | null;
  theme: string | null;
  dishes: string[];
  message: string | null;
  /** vendors the customer would like (CMP-04) */
  wishes: { id: string; name: string }[];
}

/** The vendors named in a request, as the owner knows them. */
export async function listWishes(ctx: BusinessContext, enquiryId: string): Promise<{ id: string; name: string }[]> {
  if (!/^[a-f0-9]{24}$/i.test(enquiryId)) return [];
  await connectDb();
  const row = await scoped(Enquiry, ctx).findById(enquiryId);
  if (!row || row.preferredVendorIds.length === 0) return [];
  const vendors = await scoped(Vendor, ctx, { includeArchived: true }).find({ _id: { $in: row.preferredVendorIds } });
  return vendors.map((v) => ({ id: v._id.toHexString(), name: v.businessName }));
}

export async function getEnquiry(ctx: BusinessContext, id: string): Promise<EnquiryRecord | null> {
  if (!/^[a-f0-9]{24}$/i.test(id)) return null;
  await connectDb();
  const r = await scoped(Enquiry, ctx).findById(id);
  if (!r?.request) return null;
  const statuses = await findCaseStatuses(ctx, [r._id]);
  return {
    id,
    number: r.enquiryNumber,
    name: r.contact?.name ?? "",
    phone: localPhone(r.contact?.phone ?? ""),
    phoneE164: r.contact?.phone ?? "",
    email: r.contact?.email ?? "",
    customerId: r.customerId.toHexString(),
    locale: r.locale,
    event: r.request.eventType.name?.en ?? "",
    eventDate: r.request.eventDate ?? null,
    guests: r.request.guestCount,
    place: r.request.place,
    submittedAt: r.submittedAt.toISOString(),
    ...caseOf(statuses, id),
    categories: r.request.categories.map((c) => c.name?.en ?? c.slug),
    service: r.request.service?.name?.en ?? null,
    theme: r.request.theme?.name?.en ?? null,
    dishes: r.request.dishes.map((d) => d.en),
    message: r.request.message ?? null,
    wishes: await listWishes(ctx, id),
  };
}

/** The plan behind a request from a builder; null for a quick quote and for what the owner wrote down. */
export async function getRequestedPlan(ctx: BusinessContext, enquiryId: Types.ObjectId | null | undefined): Promise<RequestedPlan | null> {
  if (!enquiryId) return null;
  await connectDb();
  const row = await scoped(Enquiry, ctx).findById(enquiryId);
  return (row?.request?.plan as RequestedPlan | null | undefined) ?? null;
}

export interface MessageRow {
  id: string;
  name: string;
  phone: string;
  phoneE164: string;
  email: string;
  message: string;
  at: string;
  status: "new" | "read";
}

export async function listContactMessages(ctx: BusinessContext, page: number): Promise<{ items: MessageRow[]; total: number; totalPages: number }> {
  await connectDb();
  const [rows, total] = await Promise.all([
    scoped(ContactMessage, ctx).find().sort({ createdAt: -1 }).skip((page - 1) * PAGE).limit(PAGE),
    scoped(ContactMessage, ctx).countDocuments(),
  ]);
  return {
    total,
    totalPages: pages(total),
    items: rows.map((r) => ({
      id: r._id.toHexString(),
      name: r.name,
      phone: localPhone(r.phone),
      phoneE164: r.phone,
      email: r.email ?? "",
      message: r.message,
      at: r.createdAt.toISOString(),
      status: r.status === "new" ? "new" : "read",
    })),
  };
}
