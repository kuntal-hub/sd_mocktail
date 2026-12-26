import { Types } from "mongoose";
import { limits } from "@/config/limits";
import { AVERAGE_FROM } from "@/core/reviews";
import { toLocalDate } from "@/core/dates";
import { connectDb } from "@/lib/db/mongoose";
import { publicCache } from "@/lib/db/public-cache";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { Booking, type BookingDoc } from "@/modules/bookings/model";
import { caseNumber } from "@/modules/bookings/notices";
import { type Text2, text2 } from "@/modules/catalog/dto";
import { listEventTypes } from "@/modules/catalog/queries";
import { Review, type ReviewDoc } from "./model";
import type { TestimonialFormValues } from "./schema";

const photosOf = (r: ReviewDoc): string[] => r.photoAssetIds.map((id) => `/api/photos/${id.toHexString()}`);

/** What visitors see. No permission note, no booking or customer id. */
export interface PublicReview {
  id: string;
  /** true: told to the owner directly, without a rating */
  external: boolean;
  name: string;
  text: string;
  locale: "en" | "bn";
  /** YYYY-MM-DD */
  date: string | null;
  rating: number | null;
  eventType: Text2 | null;
  reply: string;
  photos: string[];
  featured: boolean;
}

export interface PublicReviews {
  items: PublicReview[];
  /** null below three approved customer reviews */
  average: { value: number; count: number } | null;
}

export async function listPublicReviews(ctx: BusinessContext): Promise<PublicReviews> {
  return cachedReviews(ctx.businessId.toHexString());
}

async function cachedReviews(businessId: string): Promise<PublicReviews> {
  "use cache";
  publicCache("reviews", "catalog");
  await connectDb();
  const ctx = { businessId: new Types.ObjectId(businessId) };
  const [rows, eventTypes, rated] = await Promise.all([
    scoped(Review, ctx).find({ status: "approved" }).sort({ featured: -1, createdAt: -1 }).limit(limits.pagination.maxPageSize),
    listEventTypes(ctx),
    Review.aggregate<{ count: number; value: number }>([
      { $match: { businessId: ctx.businessId, archivedAt: null, status: "approved", source: "customer", overall: { $ne: null } } },
      { $group: { _id: null, count: { $sum: 1 }, value: { $avg: "$overall" } } },
    ]),
  ]);
  const average = rated[0];
  return {
    items: rows.map((r) => ({
      id: r._id.toHexString(),
      external: r.source === "external",
      name: r.displayName,
      text: r.text,
      locale: r.locale,
      date: r.external?.date ?? r.createdAt.toISOString().slice(0, 10),
      rating: r.source === "customer" ? (r.overall ?? null) : null,
      eventType: eventTypes.find((e) => e.id === r.eventTypeId?.toHexString())?.name ?? null,
      reply: r.reply?.text ?? "",
      photos: photosOf(r),
      featured: r.featured,
    })),
    average: average && average.count >= AVERAGE_FROM ? { value: Math.round(average.value * 10) / 10, count: average.count } : null,
  };
}

/** Whether anyone may see this photo: it belongs to a review the owner has approved. */
export async function isPublicReviewPhoto(ctx: BusinessContext, assetId: Types.ObjectId): Promise<boolean> {
  await connectDb();
  return Boolean(await scoped(Review, ctx).exists({ photoAssetIds: assetId, status: "approved" }));
}

// Customer --------------------------------------------------------------------------------------

export interface ReviewPage {
  event: Text2;
  /** false until the booking is completed */
  open: boolean;
  /** their own name, to start the form with */
  name: string;
  services: { categoryId: string; name: Text2 }[];
  review: {
    status: "pending" | "approved" | "hidden";
    overall: number;
    text: string;
    locale: "en" | "bn";
    services: { categoryId: string; name: Text2; rating: number }[];
    photos: string[];
    reply: string;
  } | null;
}

/** One row for each kind of service, however many of its items were booked. */
const reviewable = (b: BookingDoc): ReviewPage["services"] => [
  ...new Map(b.services.map((s) => [s.categoryId.toHexString(), { categoryId: s.categoryId.toHexString(), name: text2(s.name) }])).values(),
];

/** Null when the booking is not theirs. */
export async function getReviewPage(customer: BusinessContext & { customerId: Types.ObjectId; name: string }, bookingId: string): Promise<ReviewPage | null> {
  if (!/^[a-f0-9]{24}$/i.test(bookingId)) return null;
  await connectDb();
  const booking = (await scoped(Booking, customer).findOne({ _id: new Types.ObjectId(bookingId), customerId: customer.customerId })) as BookingDoc | null;
  if (!booking) return null;
  const row = await scoped(Review, customer).findOne({ bookingId: booking._id, customerId: customer.customerId });
  const services = reviewable(booking);
  return {
    event: text2(booking.eventName),
    open: booking.status === "COMPLETED",
    name: customer.name,
    services,
    review: row && {
      status: row.status,
      overall: row.overall!,
      text: row.text,
      locale: row.locale,
      services: services.flatMap((s) => row.perService.filter((p) => p.categoryId.toHexString() === s.categoryId).map((p) => ({ ...s, rating: p.rating }))),
      photos: photosOf(row),
      reply: row.reply?.text ?? "",
    },
  };
}

/** Whether a completed booking of theirs still waits for their review, or already has one. */
export async function hasReview(ctx: BusinessContext, bookingId: Types.ObjectId): Promise<boolean> {
  await connectDb();
  return Boolean(await scoped(Review, ctx).exists({ bookingId }));
}

// Owner -----------------------------------------------------------------------------------------

export interface ReviewRow {
  id: string;
  name: string;
  external: boolean;
  text: string;
  locale: "en" | "bn";
  date: string | null;
  overall: number | null;
  services: { name: string; rating: number }[];
  photos: string[];
  booking: { id: string; number: string } | null;
  status: "pending" | "approved" | "hidden";
  hiddenReason: string;
  reply: string;
  featured: boolean;
  version: number;
}

/** What waits for the owner first, then the newest. */
export async function listReviews(ctx: BusinessContext): Promise<ReviewRow[]> {
  await connectDb();
  const [waiting, others] = await Promise.all(
    [{ status: "pending" as const }, { status: { $ne: "pending" as const } }].map((filter) => scoped(Review, ctx).find(filter).sort({ createdAt: -1 }).limit(limits.pagination.maxPageSize)),
  );
  const rows = [...waiting!, ...others!];
  const bookings = (await scoped(Booking, ctx).find({ _id: { $in: rows.flatMap((r) => r.bookingId ?? []) } })) as BookingDoc[];
  const bookingOf = (r: ReviewDoc) => bookings.find((b) => r.bookingId && b._id.equals(r.bookingId));
  return rows.map((r) => ({
    id: r._id.toHexString(),
    name: r.displayName,
    external: r.source === "external",
    text: r.text,
    locale: r.locale,
    date: r.external?.date ?? toLocalDate(r.createdAt),
    overall: r.overall ?? null,
    services: r.perService.map((p) => ({ name: text2(bookingOf(r)?.services.find((s) => s.categoryId.equals(p.categoryId))?.name).en, rating: p.rating })),
    photos: photosOf(r),
    booking: r.bookingId ? { id: r.bookingId.toHexString(), number: caseNumber(bookingOf(r)!) } : null,
    status: r.status,
    hiddenReason: r.hiddenReason ?? "",
    reply: r.reply?.text ?? "",
    featured: r.featured,
    version: r.version,
  }));
}

export async function getTestimonialForm(ctx: BusinessContext, id: string): Promise<TestimonialFormValues | null> {
  if (!/^[a-f0-9]{24}$/i.test(id)) return null;
  await connectDb();
  const row = await scoped(Review, ctx).findById(id);
  if (!row || row.source !== "external") return null;
  return {
    id,
    name: row.displayName,
    date: row.external?.date ?? "",
    eventTypeId: row.eventTypeId?.toHexString() ?? "",
    text: row.text,
    locale: row.locale,
    permissionNote: row.external?.permissionNote ?? "",
    permission: true,
    version: row.version,
  };
}
