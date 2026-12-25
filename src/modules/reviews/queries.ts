import { Types } from "mongoose";
import { limits } from "@/config/limits";
import { connectDb } from "@/lib/db/mongoose";
import { publicCache } from "@/lib/db/public-cache";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import type { Text2 } from "@/modules/catalog/dto";
import { listEventTypes } from "@/modules/catalog/queries";
import { Review } from "./model";
import type { TestimonialFormValues } from "./schema";

/** An average is shown only from this many approved customer reviews (REV-04). */
const AVERAGE_FROM = 3;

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
      featured: r.featured,
    })),
    average: average && average.count >= AVERAGE_FROM ? { value: Math.round(average.value * 10) / 10, count: average.count } : null,
  };
}

// Owner -----------------------------------------------------------------------------------------

export interface ReviewRow {
  id: string;
  name: string;
  external: boolean;
  text: string;
  date: string | null;
  shown: boolean;
  featured: boolean;
  version: number;
}

export async function listReviews(ctx: BusinessContext): Promise<ReviewRow[]> {
  await connectDb();
  const rows = await scoped(Review, ctx).find().sort({ createdAt: -1 }).limit(limits.pagination.maxPageSize);
  return rows.map((r) => ({
    id: r._id.toHexString(),
    name: r.displayName,
    external: r.source === "external",
    text: r.text,
    date: r.external?.date ?? null,
    shown: r.status === "approved",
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
