import type { Types } from "mongoose";
import type { ServiceKey } from "@/core/service-types";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { workKey } from "@/modules/assignments/constants";
import { VendorAssignment } from "@/modules/assignments/model";
import { Booking } from "@/modules/bookings/model";
import { type Text2, text2 } from "@/modules/catalog/dto";
import { Review } from "./model";

export interface ServiceRating {
  rating: number;
  serviceKey: ServiceKey;
  event: Text2;
  eventDate: string | null;
  /** the customer's words about the whole event; null unless the review is on the website */
  text: string | null;
  locale: "en" | "bn";
}

/**
 * What customers said about the services a vendor did, from their completed work. The customer rates
 * a service, not a company, so a rating counts for the vendor who did that service at that event.
 * `approvedOnly` for everyone but the owner: what the owner has not approved is not public.
 */
export async function ratingsOfVendors(ctx: BusinessContext, vendorIds: Types.ObjectId[], approvedOnly: boolean): Promise<Map<string, ServiceRating[]>> {
  const result = new Map<string, ServiceRating[]>(vendorIds.map((id) => [id.toHexString(), []]));
  if (vendorIds.length === 0) return result;
  await connectDb();
  const work = await scoped(VendorAssignment, ctx).find({ vendorId: { $in: vendorIds }, status: "completed" });
  if (work.length === 0) return result;
  const reviews = await scoped(Review, ctx)
    .find({ source: "customer", bookingId: { $in: work.map((w) => w.bookingId) }, ...(approvedOnly ? { status: "approved" } : {}) })
    .sort({ createdAt: -1 });
  const bookings = await scoped(Booking, ctx).find({ _id: { $in: reviews.map((r) => r.bookingId!) } });
  for (const review of reviews) {
    const booking = bookings.find((b) => b._id.equals(review.bookingId!));
    if (!booking) continue;
    for (const { categoryId, rating } of review.perService) {
      const service = booking.services.find((s) => s.categoryId.equals(categoryId));
      if (!service) continue;
      const serviceKey = workKey(service.key);
      for (const w of work) {
        if (!w.bookingId.equals(booking._id) || !w.serviceKeys.includes(serviceKey)) continue;
        result.get(w.vendorId.toHexString())!.push({
          rating,
          serviceKey,
          event: text2(booking.eventName),
          eventDate: booking.eventDate ?? null,
          text: review.status === "approved" ? review.text : null,
          locale: review.locale,
        });
      }
    }
  }
  return result;
}
