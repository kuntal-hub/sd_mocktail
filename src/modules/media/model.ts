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
  },
  { collection: "mediaAssets" },
);
mediaAssetSchema.plugin(basePlugin);
mediaAssetSchema.index({ businessId: 1, ownerKind: 1, ownerId: 1, purpose: 1 });
mediaAssetSchema.index({ status: 1, createdAt: 1 });

export type MediaAssetDoc = InferSchemaType<typeof mediaAssetSchema> & BaseFields;
export const MediaAsset = defineModel<MediaAssetDoc>("MediaAsset", mediaAssetSchema);
