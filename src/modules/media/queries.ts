import type { Types } from "mongoose";
import type { MediaPurpose } from "@/core/media";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { getStorage } from "@/lib/storage";
import { MediaAsset, type MediaAssetDoc } from "./model";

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

/**
 * A picture shown through /api/photos instead of by its own address. The caller decides who may see it;
 * naming the purpose here keeps documents and bills out of reach whoever asks. `belongsTo` is left out
 * for the owner of the business and for approved photos, which are for everyone.
 */
export type PhotoReader = BusinessContext & {
  purpose: readonly Extract<MediaPurpose, "vendor_portfolio" | "design_photo" | "tracker_photo" | "payment_proof" | "review_photo" | "event_photo">[];
  belongsTo?: { kind: MediaAssetDoc["ownerKind"]; id: Types.ObjectId };
};

export async function readPhoto(
  reader: PhotoReader,
  assetId: Types.ObjectId,
): Promise<{ body: Uint8Array; contentType: string } | null> {
  await connectDb();
  const asset = await scoped(MediaAsset, reader).findOne({
    _id: assetId,
    status: "ready",
    purpose: { $in: [...reader.purpose] },
    ...(reader.belongsTo ? { ownerKind: reader.belongsTo.kind, ownerId: reader.belongsTo.id } : {}),
  });
  if (!asset) return null;
  const body = await getStorage().read(asset.key, asset.visibility);
  return body ? { body, contentType: asset.contentType } : null;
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

/** One photo as the website shows it: sizes for <picture>, its shape, and a tiny blurred stand-in. */
export interface Picture {
  src: string;
  avif: string;
  webp: string;
  width: number;
  height: number;
  blur: string | null;
}

/** The website's copies of these photos, by id. A photo that is missing is simply not in the map. */
export async function getPictures(
  ctx: BusinessContext,
  ids: readonly (Types.ObjectId | null | undefined)[],
): Promise<Map<string, Picture>> {
  const wanted = ids.filter((id): id is Types.ObjectId => Boolean(id));
  if (wanted.length === 0) return new Map();
  await connectDb();
  const rows = await scoped(MediaAsset, ctx).find({ _id: { $in: wanted }, visibility: "public", status: "ready" });
  const storage = getStorage();
  const set = (row: (typeof rows)[number], type: string) =>
    row.variants
      .filter((v) => v.contentType === type)
      .map((v) => `${storage.publicUrl(v.key)} ${v.width}w`)
      .join(", ");
  return new Map(
    rows
      .filter((row) => row.width && row.height)
      .map((row) => [
        row._id.toHexString(),
        {
          src: storage.publicUrl(row.key),
          avif: set(row, "image/avif"),
          webp: set(row, "image/webp"),
          width: row.width!,
          height: row.height!,
          blur: row.blurDataUrl ?? null,
        },
      ]),
  );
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
