import type { Types } from "mongoose";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { getStorage } from "@/lib/storage";
import { MediaAsset } from "./model";

/** Private links work just long enough to open the file. */
const LINK_SECONDS = 60;

/**
 * Who asks for a file: the owner may open every file of the business, a vendor only their own.
 * Anything else is "not there" (SEC-02).
 */
export type FileReader = BusinessContext & { vendorId?: Types.ObjectId };

export async function fileLink(reader: FileReader, assetId: Types.ObjectId): Promise<string | null> {
  await connectDb();
  const asset = await scoped(MediaAsset, reader).findOne({
    _id: assetId,
    status: "ready",
    ...(reader.vendorId ? { ownerKind: "vendor", ownerId: reader.vendorId } : {}),
  });
  if (!asset) return null;
  const storage = getStorage();
  return asset.visibility === "public" ? storage.publicUrl(asset.key) : storage.signedUrl(asset.key, LINK_SECONDS);
}

export async function mediaNames(
  ctx: BusinessContext,
  ids: Types.ObjectId[],
): Promise<Map<string, { name: string; bytes: number }>> {
  if (ids.length === 0) return new Map();
  await connectDb();
  const rows = await scoped(MediaAsset, ctx).find({ _id: { $in: ids } });
  return new Map(rows.map((r) => [r._id.toHexString(), { name: r.name, bytes: r.bytes }]));
}

/** The address of a public file, or null when it is not there (any more). */
export async function publicMediaUrl(ctx: BusinessContext, assetId: Types.ObjectId): Promise<string | null> {
  await connectDb();
  const asset = await scoped(MediaAsset, ctx).findOne({ _id: assetId, visibility: "public", status: "ready" });
  return asset ? getStorage().publicUrl(asset.key) : null;
}

/** The addresses of several public files at once, by asset id; missing files are left out. */
export async function publicMediaUrls(ctx: BusinessContext, ids: Types.ObjectId[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  await connectDb();
  const rows = await scoped(MediaAsset, ctx).find({ _id: { $in: ids }, visibility: "public", status: "ready" });
  const storage = getStorage();
  return new Map(rows.map((r) => [r._id.toHexString(), storage.publicUrl(r.key)]));
}
