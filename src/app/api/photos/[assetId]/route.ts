import { Types } from "mongoose";
import { NextResponse } from "next/server";
import type { BusinessContext } from "@/lib/db/scoped";
import { getActor, type Actor } from "@/lib/auth/guards";
import { getBusinessContext } from "@/modules/business/queries";
import { isOwnEventPhoto } from "@/modules/assignments/tracker-queries";
import { findCustomerIdByUser } from "@/modules/customers/queries";
import { getSharedDesign } from "@/modules/designs/queries";
import { type PhotoReader, readPhoto } from "@/modules/media/queries";
import { isPublicReviewPhoto } from "@/modules/reviews/queries";
import { findShare } from "@/modules/shares/queries";
import { findVendorAccessByUser, isPublicPortfolioPhoto } from "@/modules/vendors/queries";

/**
 * Shows a vendor's portfolio photo (VEN-06) or the photo on a customer's invitation (§14.4). The file
 * itself is private in storage, so who may see it is decided here on every request:
 * - a portfolio photo: its vendor, the owner, and everyone once the owner has approved it;
 * - a vendor's photo of the work on the day (VEN-09): that vendor and the owner;
 * - the owner's photo of an event (TRK-02): its customer, until the owner takes it back, and the owner;
 * - the screenshot of a payment (PAY-03): the customer who sent it and the owner;
 * - a photo with a review (REV-01): that customer, the owner, and everyone while the review is approved;
 * - an invitation photo: its customer, and whoever holds a working private link (`?t=`) to that card.
 * It is sent by us, not by a redirect: a page may then show and save it (the content policy allows
 * pictures only from this website and the public storage address).
 */
export async function GET(request: Request, ctx: RouteContext<"/api/photos/[assetId]">) {
  const { assetId } = await ctx.params;
  if (!/^[0-9a-f]{24}$/.test(assetId)) return missing();
  const id = new Types.ObjectId(assetId);
  const business = await getBusinessContext();

  if (await isPublicPortfolioPhoto(business, id)) {
    return (await send({ ...business, purpose: ["vendor_portfolio"] }, id, "public, max-age=300")) ?? missing();
  }
  if (await isPublicReviewPhoto(business, id)) {
    return (await send({ ...business, purpose: ["review_photo"] }, id, "public, max-age=300")) ?? missing();
  }
  const token = new URL(request.url).searchParams.get("t");
  const reader = token ? await readerByLink(business, token, assetId) : await readerByAccount(await getActor(), id);
  return (reader && (await send(reader, id, "private, no-store"))) ?? missing();
}

async function readerByAccount(actor: Actor | null, assetId: Types.ObjectId): Promise<PhotoReader | null> {
  if (!actor) return null;
  const { businessId } = actor;
  if (actor.role === "owner") return { businessId, purpose: ["vendor_portfolio", "tracker_photo", "payment_proof", "review_photo", "event_photo"] };
  if (actor.role === "customer") {
    const id = await findCustomerIdByUser(actor, actor.userId);
    if (id && (await isOwnEventPhoto({ businessId, customerId: id }, assetId))) return { businessId, purpose: ["event_photo"] };
    return id ? { businessId, purpose: ["design_photo", "payment_proof", "review_photo"], belongsTo: { kind: "customer", id } } : null;
  }
  const vendor = await findVendorAccessByUser(actor, actor.userId);
  return vendor?.status === "approved"
    ? { businessId, purpose: ["vendor_portfolio", "tracker_photo"], belongsTo: { kind: "vendor", id: vendor.id } }
    : null;
}

async function readerByLink(business: BusinessContext, token: string, assetId: string): Promise<PhotoReader | null> {
  const share = await findShare(business, token);
  if (share?.kind !== "design") return null;
  const shared = await getSharedDesign(business, share.resourceId);
  if (shared?.design.kind !== "invitation" || shared.design.photoId !== assetId) return null;
  return { ...business, purpose: ["design_photo"], belongsTo: { kind: "customer", id: shared.customerId } };
}

async function send(reader: PhotoReader, id: Types.ObjectId, cache: string): Promise<NextResponse | null> {
  const photo = await readPhoto(reader, id);
  if (!photo) return null;
  return new NextResponse(photo.body as Uint8Array<ArrayBuffer>, {
    headers: { "Content-Type": photo.contentType, "Cache-Control": cache, "X-Content-Type-Options": "nosniff" },
  });
}

const missing = () => new NextResponse(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
