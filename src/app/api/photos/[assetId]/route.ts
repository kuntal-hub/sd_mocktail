import { Types } from "mongoose";
import { NextResponse } from "next/server";
import { getActor, type Actor } from "@/lib/auth/guards";
import { getBusinessContext } from "@/modules/business/queries";
import { type PhotoReader, readPhoto } from "@/modules/media/queries";
import { findVendorAccessByUser, isPublicPortfolioPhoto } from "@/modules/vendors/queries";

/**
 * Shows a photo a vendor sent for their portfolio (VEN-06). The file itself is private in storage, so
 * who may see it is decided here on every request: its vendor, the owner, and everyone once the owner
 * has approved it. It is sent by us, not by a redirect: a page may then show and save it (the content
 * policy allows pictures only from this website and the public storage address).
 */
export async function GET(_request: Request, ctx: RouteContext<"/api/photos/[assetId]">) {
  const { assetId } = await ctx.params;
  if (!/^[0-9a-f]{24}$/.test(assetId)) return missing();
  const id = new Types.ObjectId(assetId);
  const business = await getBusinessContext();

  if (await isPublicPortfolioPhoto(business, id)) return send(business, id, "public, max-age=300");
  const actor = await getActor();
  const reader = actor ? await readerFor(actor) : null;
  return reader ? send(reader, id, "private, no-store") : missing();
}

async function readerFor(actor: Actor): Promise<PhotoReader | null> {
  const { businessId } = actor;
  if (actor.role === "owner") return { businessId };
  if (actor.role !== "vendor") return null;
  const vendor = await findVendorAccessByUser(actor, actor.userId);
  return vendor?.status === "approved" ? { businessId, belongsTo: { kind: "vendor", id: vendor.id } } : null;
}

async function send(reader: PhotoReader, id: Types.ObjectId, cache: string) {
  const photo = await readPhoto(reader, id);
  if (!photo) return missing();
  return new NextResponse(photo.body as Uint8Array<ArrayBuffer>, {
    headers: { "Content-Type": photo.contentType, "Cache-Control": cache, "X-Content-Type-Options": "nosniff" },
  });
}

const missing = () => new NextResponse(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
