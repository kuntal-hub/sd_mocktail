import { randomBytes } from "node:crypto";
import type { Types } from "mongoose";
import { AppError, notFound } from "@/core/errors";
import { acceptsType, EXTENSIONS, MEDIA_PURPOSES } from "@/core/media";
import { connectDb } from "@/lib/db/mongoose";
import type { BusinessContext } from "@/lib/db/scoped";
import { cleanText } from "@/lib/sanitize";
import { getStorage, type UploadTicket } from "@/lib/storage";
import { MediaAsset, type MediaAssetDoc } from "./model";
import type { UploadStart } from "./schema";

/** Who the file will belong to. Built from the session by the action, never from the browser. */
export interface MediaOwner extends BusinessContext {
  userId: Types.ObjectId;
  ownerKind: MediaAssetDoc["ownerKind"];
  ownerId: Types.ObjectId;
}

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

/** Deletes the file, then its row; a row that is left behind can be tried again, a lost file cannot. */
export async function removeAsset(owner: MediaOwner, assetId: Types.ObjectId): Promise<void> {
  const asset = await MediaAsset.findOne({ ...ownedBy(owner), _id: assetId }).lean();
  if (!asset) return;
  await getStorage().delete(asset.key, asset.visibility);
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
