import { Types } from "mongoose";
import { NextResponse } from "next/server";
import { isAppError } from "@/core/errors";
import { getActor, requireVendor } from "@/lib/auth/guards";
import { type FileReader, fileLink } from "@/modules/media/queries";

const HEADERS = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
const refuse = (status: 401 | 404) => new NextResponse(null, { status, headers: HEADERS });

/**
 * Opens a private file for its vendor or the owner (VEN-02, SEC-07): checks who asks on every
 * request, then sends them to a link that stops working after a minute.
 */
export async function GET(_request: Request, ctx: RouteContext<"/api/files/[assetId]">) {
  const { assetId } = await ctx.params;
  const actor = await getActor();
  if (!actor) return refuse(401);
  if (!/^[0-9a-f]{24}$/.test(assetId)) return refuse(404);
  let reader: FileReader;
  if (actor.role === "owner") {
    reader = { businessId: actor.businessId };
  } else {
    try {
      const vendor = await requireVendor();
      reader = { businessId: vendor.businessId, vendorId: vendor.vendorId };
    } catch (error) {
      if (isAppError(error)) return refuse(404);
      throw error;
    }
  }
  const link = await fileLink(reader, new Types.ObjectId(assetId));
  if (!link) return refuse(404);
  return new NextResponse(null, { status: 302, headers: { ...HEADERS, Location: link } });
}
