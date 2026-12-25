import { Schema, type InferSchemaType } from "mongoose";
import { MEDIA_PURPOSE_KEYS } from "@/core/media";
import { type BaseFields, basePlugin } from "@/lib/db/base-plugin";
import { defineModel } from "@/lib/db/model";

/**
 * mediaAssets (DATA-MODEL §10): one row per uploaded file; the file itself is in storage.
 * `pending` until the server has looked at the stored file itself (SEC-07).
 */
const mediaAssetSchema = new Schema(
  {
    provider: { type: String, enum: ["local", "cloudinary"], required: true },
    key: { type: String, required: true },
    contentType: { type: String, required: true },
    bytes: { type: Number, required: true },
    /** The name the person's file had, shown back to them. */
    name: { type: String, required: true, maxlength: 200 },
    visibility: { type: String, enum: ["public", "private"], required: true },
    ownerKind: { type: String, enum: ["business", "vendor", "customer"], required: true },
    ownerId: { type: Schema.Types.ObjectId, required: true },
    purpose: { type: String, enum: MEDIA_PURPOSE_KEYS, required: true },
    status: { type: String, enum: ["pending", "ready"], required: true, default: "pending" },
    /** Pictures only: the website's own copies, smallest first. `key` is then the largest WebP. */
    width: { type: Number, default: null },
    height: { type: Number, default: null },
    blurDataUrl: { type: String, default: null },
    variants: {
      type: [
        {
          _id: false,
          key: { type: String, required: true },
          contentType: { type: String, enum: ["image/avif", "image/webp"], required: true },
          width: { type: Number, required: true },
          bytes: { type: Number, required: true },
        },
      ],
      default: [],
    },
    /** SHA-256 of the original file, so the same photo is never added twice. */
    contentHash: { type: String, default: null },
  },
  { collection: "mediaAssets" },
);
mediaAssetSchema.plugin(basePlugin);
mediaAssetSchema.index({ businessId: 1, ownerKind: 1, ownerId: 1, purpose: 1 });
mediaAssetSchema.index({ status: 1, createdAt: 1 });
mediaAssetSchema.index({ businessId: 1, contentHash: 1 });

export type MediaAssetDoc = InferSchemaType<typeof mediaAssetSchema> & BaseFields;
export const MediaAsset = defineModel<MediaAssetDoc>("MediaAsset", mediaAssetSchema);
