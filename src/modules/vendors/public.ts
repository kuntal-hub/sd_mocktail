import { Types } from "mongoose";
import type { LocalDate } from "@/core/dates";
import { type Average, publicAverage } from "@/core/reviews";
import { SERVICE_KEYS, type ServiceKey } from "@/core/service-types";
import { type DayMark, dayMark } from "@/core/vendor-work";
import { connectDb } from "@/lib/db/mongoose";
import { publicCache } from "@/lib/db/public-cache";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { type Text2, text2 } from "@/modules/catalog/dto";
import { ServiceZone } from "@/modules/pricing/model";
import { ratingsOfVendors } from "@/modules/reviews/vendor-ratings";
import { Vendor, VendorAvailability, VendorPortfolioItem } from "./model";

/**
 * What everyone may see of a vendor (CMP-01, CMP-02): only one who is approved and whom the owner has
 * put on the website, under the name and with the words and prices the owner chose. Fields by hand:
 * never a phone number, an email, a rate card or anything the vendor wrote that nobody has read.
 */
export interface PublicVendor {
  id: string;
  name: string;
  summary: Text2;
  serviceKeys: ServiceKey[];
  /** zones of the owner; empty means nothing is stated */
  areas: Text2[];
  featured: boolean;
  /** the owner's public "from" prices (IMP-09); a service that is not here is "Price on Request" */
  prices: { serviceKey: ServiceKey; paise: number }[];
  photos: { url: string; serviceKey: ServiceKey; caption: Text2 }[];
  ratings: { serviceKey: ServiceKey; average: Average | null; count: number; words: { text: string; locale: "en" | "bn"; event: Text2 }[] }[];
}

/** So many of a vendor's photos and of the customers' words are compared. */
const PHOTOS = 4;
const WORDS = 2;

/** Featured vendors first, in the owner's order, then the others by name (CMP-05). */
export async function listPublicVendors(ctx: BusinessContext): Promise<PublicVendor[]> {
  return cachedVendors(ctx.businessId.toHexString());
}

async function cachedVendors(businessId: string): Promise<PublicVendor[]> {
  "use cache";
  publicCache("vendors", "reviews", "zones");
  await connectDb();
  const ctx = { businessId: new Types.ObjectId(businessId) };
  const vendors = await scoped(Vendor, ctx).find({ status: "approved", "publicProfile.published": true });
  const ids = vendors.map((v) => v._id);
  const [zones, photos, ratings] = await Promise.all([
    scoped(ServiceZone, ctx).find({ _id: { $in: vendors.flatMap((v) => v.zoneIds) } }),
    scoped(VendorPortfolioItem, ctx).find({ vendorId: { $in: ids }, status: "approved" }).sort({ createdAt: -1, _id: -1 }),
    ratingsOfVendors(ctx, ids, true),
  ]);
  return vendors
    .map((v) => ({
      order: v.publicProfile?.featured ? (v.publicProfile.featuredOrder ?? 0) : Infinity,
      vendor: {
        id: v._id.toHexString(),
        name: v.publicProfile?.displayName || v.businessName,
        summary: text2(v.publicProfile?.summary),
        serviceKeys: SERVICE_KEYS.filter((k) => v.serviceKeys.includes(k)),
        areas: zones.filter((z) => v.zoneIds.some((id) => id.equals(z._id))).map((z) => text2(z.name)),
        featured: v.publicProfile?.featured ?? false,
        prices: (v.publicProfile?.fromPrices ?? []).filter((p) => v.serviceKeys.includes(p.serviceKey)).map((p) => ({ serviceKey: p.serviceKey, paise: p.paise! })),
        photos: v.serviceKeys.flatMap((serviceKey) =>
          photos
            .filter((p) => p.vendorId.equals(v._id) && p.serviceKey === serviceKey)
            .slice(0, PHOTOS)
            .map((p) => ({ url: `/api/photos/${p.mediaAssetId.toHexString()}`, serviceKey, caption: text2(p.caption) })),
        ),
        ratings: v.serviceKeys.flatMap((serviceKey) => {
          const mine = ratings.get(v._id.toHexString())!.filter((r) => r.serviceKey === serviceKey);
          if (mine.length === 0) return [];
          const words = mine.flatMap((r) => (r.text ? [{ text: r.text, locale: r.locale, event: r.event }] : [])).slice(0, WORDS);
          return [{ serviceKey, average: publicAverage(mine.map((r) => r.rating)), count: mine.length, words }];
        }),
      } satisfies PublicVendor,
    }))
    .sort((a, b) => (a.order === b.order ? a.vendor.name.localeCompare(b.vendor.name) : a.order - b.order))
    .map((x) => x.vendor);
}

/**
 * What these vendors have said about one day. Never cached, and no reason given: whether they work for
 * us or are away is nobody else's business. A day without a mark is not known, so it is not "free".
 */
export async function vendorsOnDay(ctx: BusinessContext, vendorIds: readonly string[], date: LocalDate): Promise<Map<string, DayMark>> {
  const result = new Map<string, DayMark>(vendorIds.map((id) => [id, "unknown"]));
  if (vendorIds.length === 0) return result;
  await connectDb();
  const rows = await scoped(VendorAvailability, ctx).find({ vendorId: { $in: vendorIds.map((id) => new Types.ObjectId(id)) }, date });
  for (const row of rows) result.set(row.vendorId.toHexString(), dayMark(row));
  return result;
}

export interface VendorWish {
  id: string;
  /** null: no longer on the website */
  name: string | null;
}

/** The vendors a customer would like, by the names they saw. */
export async function wishesOf(ctx: BusinessContext, ids: readonly Types.ObjectId[]): Promise<VendorWish[]> {
  if (ids.length === 0) return [];
  const known = await listPublicVendors(ctx);
  return ids.map((id) => ({ id: id.toHexString(), name: known.find((v) => v.id === id.toHexString())?.name ?? null }));
}
