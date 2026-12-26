import { createHash, randomBytes } from "node:crypto";
import type { Types } from "mongoose";
import { AppError, notFound } from "@/core/errors";
import { acceptsType, EXTENSIONS, MEDIA_PURPOSES } from "@/core/media";
import { connectDb } from "@/lib/db/mongoose";
import type { BusinessContext } from "@/lib/db/scoped";
import { cleanText } from "@/lib/sanitize";
import { getStorage, type UploadTicket } from "@/lib/storage";
import { MediaAsset, type MediaAssetDoc } from "./model";
import { makeCopies } from "./pictures";
import { withoutPersonalDetails } from "./videos";
import type { UploadStart } from "./schema";

/** Who the file will belong to. Built from the session by the action, never from the browser. */
export interface MediaOwner extends BusinessContext {
  userId: Types.ObjectId;
  ownerKind: MediaAssetDoc["ownerKind"];
  ownerId: Types.ObjectId;
}

/** Photos for the website. Their originals may carry the place where they were taken, so only copies are shown. */
export type PhotoPurpose = "photo" | "service" | "dish" | "package";

const ABANDONED_AFTER_MS = 60 * 60 * 1000;

const badType = () => new AppError("VALIDATION", { messageKey: "validation.fileType" });
const badSize = () => new AppError("VALIDATION", { messageKey: "validation.fileSize" });

/**
 * Step 1: check the type and size, note the upload, and sign one upload to one new address (SEC-07).
 * The file goes from the browser straight to storage, never through our functions (§3.3).
 */
export async function startUpload(
  owner: MediaOwner,
  input: UploadStart,
): Promise<{ assetId: string; ticket: UploadTicket }> {
  const rule = MEDIA_PURPOSES[input.purpose];
  if (!acceptsType(input.purpose, input.type)) throw badType();
  if (input.size > rule.maxBytes) throw badSize();
  await connectDb();
  await forgetAbandoned(owner);
  const storage = getStorage();
  const key = `${input.purpose.replace(/_/g, "-")}/${randomBytes(16).toString("hex")}.${EXTENSIONS[input.type]}`;
  const [asset] = await MediaAsset.create([
    {
      businessId: owner.businessId,
      createdBy: owner.userId,
      provider: storage.name,
      key,
      contentType: input.type,
      bytes: input.size,
      name: cleanText(input.name, { maxLength: 200 }) || "file",
      visibility: rule.visibility,
      ownerKind: owner.ownerKind,
      ownerId: owner.ownerId,
      purpose: input.purpose,
    },
  ]);
  if (!asset) throw new Error("media asset was not created");
  const ticket = await storage.createUpload({
    key,
    contentType: input.type,
    visibility: rule.visibility,
    maxBytes: rule.maxBytes,
  });
  return { assetId: asset._id.toHexString(), ticket };
}

/**
 * Step 2: look at the stored file itself. A wrong type or size is deleted, whatever step 1 was told.
 * The caller then attaches the asset to its record, in the same transaction if there is more to save.
 */
export async function finishUpload(
  owner: MediaOwner,
  assetId: Types.ObjectId,
  purpose: MediaAssetDoc["purpose"],
): Promise<MediaAssetDoc> {
  await connectDb();
  const asset = await MediaAsset.findOne({ ...ownedBy(owner), _id: assetId, purpose, status: "pending" }).lean();
  if (!asset) throw notFound();
  const stored = await getStorage().inspect(asset.key, asset.visibility);
  if (!stored) throw new AppError("VALIDATION", { messageKey: "validation.fileMissing" });
  const tooLarge = stored.bytes > MEDIA_PURPOSES[purpose].maxBytes;
  if (tooLarge || stored.contentType !== asset.contentType) {
    await removeAsset(owner, assetId);
    throw tooLarge ? badSize() : badType();
  }
  const ready = await MediaAsset.findOneAndUpdate(
    { _id: assetId, status: "pending" },
    { $set: { status: "ready", bytes: stored.bytes }, $inc: { version: 1 } },
    { returnDocument: "after" },
  ).lean();
  if (!ready) throw notFound();
  return ready;
}

export const hashOf = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");

/**
 * Stores the website's copies of one photo (AVIF and WebP in several sizes) and their row. The copies
 * carry no personal details: no GPS position, camera or date. The original itself is never stored here.
 */
export async function storePicture(
  owner: Omit<MediaOwner, "userId"> & { userId: Types.ObjectId | null },
  original: Uint8Array,
  options: { name: string; isDemo?: boolean; purpose?: PhotoPurpose },
): Promise<MediaAssetDoc> {
  const made = await makeCopies(original).catch(() => {
    throw new AppError("VALIDATION", { messageKey: "validation.fileType" });
  });
  await connectDb();
  const storage = getStorage();
  const base = `picture/${randomBytes(16).toString("hex")}`;
  const variants = made.copies.map((c) => ({
    key: `${base}/${c.width}.${c.contentType === "image/avif" ? "avif" : "webp"}`,
    contentType: c.contentType,
    width: c.width,
    bytes: c.body.byteLength,
  }));
  await Promise.all(
    made.copies.map((c, i) => storage.put(c.body, { key: variants[i]!.key, contentType: c.contentType, visibility: "public" })),
  );
  const main = variants.filter((v) => v.contentType === "image/webp").at(-1)!;
  const [asset] = await MediaAsset.create([
    {
      businessId: owner.businessId,
      createdBy: owner.userId,
      isDemo: options.isDemo ?? false,
      provider: storage.name,
      key: main.key,
      contentType: main.contentType,
      bytes: variants.reduce((sum, v) => sum + v.bytes, 0),
      name: cleanText(options.name, { maxLength: 200 }) || "photo",
      visibility: "public",
      ownerKind: owner.ownerKind,
      ownerId: owner.ownerId,
      purpose: options.purpose ?? "photo",
      status: "ready",
      width: made.width,
      height: made.height,
      blurDataUrl: made.blurDataUrl,
      variants,
      contentHash: hashOf(original),
    },
  ]);
  if (!asset) throw new Error("picture was not created");
  return asset.toObject();
}

/** Stores a video from the asset import without the place and device that phones write into it. */
export async function storeVideo(
  owner: Omit<MediaOwner, "userId"> & { userId: Types.ObjectId | null },
  original: Uint8Array,
  options: { name: string; contentType: "video/mp4" | "video/webm" },
): Promise<MediaAssetDoc> {
  const body = options.contentType === "video/mp4" ? withoutPersonalDetails(original) : original;
  await connectDb();
  const storage = getStorage();
  const key = `video/${randomBytes(16).toString("hex")}.${EXTENSIONS[options.contentType]}`;
  await storage.put(body, { key, contentType: options.contentType, visibility: "public" });
  const [asset] = await MediaAsset.create([
    {
      businessId: owner.businessId,
      createdBy: owner.userId,
      provider: storage.name,
      key,
      contentType: options.contentType,
      bytes: body.byteLength,
      name: cleanText(options.name, { maxLength: 200 }) || "video",
      visibility: "public",
      ownerKind: owner.ownerKind,
      ownerId: owner.ownerId,
      purpose: "video",
      status: "ready",
      contentHash: hashOf(original),
    },
  ]);
  if (!asset) throw new Error("video was not created");
  return asset.toObject();
}

/**
 * Step 2 for photos: checks the uploaded original, makes the website's copies, then deletes the original.
 * The picture has an id of its own: save that one, not the id of the upload.
 */
export async function finishPhoto(owner: MediaOwner, assetId: Types.ObjectId, purpose: PhotoPurpose = "photo"): Promise<MediaAssetDoc> {
  const upload = await finishUpload(owner, assetId, purpose);
  try {
    const original = await getStorage().read(upload.key, upload.visibility);
    if (!original) throw new AppError("VALIDATION", { messageKey: "validation.fileMissing" });
    return await storePicture(owner, original, { name: upload.name, purpose });
  } finally {
    await removeAsset(owner, assetId);
  }
}

/** Deletes the file, then its row; a row that is left behind can be tried again, a lost file cannot. */
export async function removeAsset(owner: MediaOwner, assetId: Types.ObjectId): Promise<void> {
  const asset = await MediaAsset.findOne({ ...ownedBy(owner), _id: assetId }).lean();
  if (!asset) return;
  const keys = asset.variants.length > 0 ? asset.variants.map((v) => v.key) : [asset.key];
  for (const key of keys) await getStorage().delete(key, asset.visibility);
  await MediaAsset.deleteOne({ _id: assetId });
}

/** Every file of a person whose details are removed (SEC-12). Called after that change is saved. */
export async function removeFilesOf(owner: MediaOwner): Promise<void> {
  const files = await MediaAsset.find(ownedBy(owner), { _id: 1 }).lean();
  for (const file of files) await removeAsset(owner, file._id);
}

const ownedBy = (owner: MediaOwner) => ({
  businessId: owner.businessId,
  ownerKind: owner.ownerKind,
  ownerId: owner.ownerId,
});

/** Uploads this person started and never finished. */
async function forgetAbandoned(owner: MediaOwner): Promise<void> {
  const old = await MediaAsset.find({
    ...ownedBy(owner),
    status: "pending",
    createdAt: { $lt: new Date(Date.now() - ABANDONED_AFTER_MS) },
  })
    .limit(10)
    .lean();
  for (const asset of old) await removeAsset(owner, asset._id);
}
