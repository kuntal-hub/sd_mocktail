import { Schema, type InferSchemaType } from "mongoose";
import { SHARE_KINDS } from "@/core/share";
import { type BaseFields, basePlugin } from "@/lib/db/base-plugin";
import { defineModel } from "@/lib/db/model";

/**
 * shareLinks (MB-07, DATA-MODEL). Only a hash of the address is stored, so nobody who reads the
 * database or a backup can open a link. `createdBy` is the person who may stop it.
 */
const shareLinkSchema = new Schema(
  {
    tokenHash: { type: String, required: true },
    kind: { type: String, enum: SHARE_KINDS, required: true },
    resourceId: { type: Schema.Types.ObjectId, required: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    lastOpenedAt: { type: Date, default: null },
    openCount: { type: Number, default: 0, min: 0 },
  },
  { collection: "shareLinks" },
);
shareLinkSchema.plugin(basePlugin);
shareLinkSchema.index({ tokenHash: 1 }, { unique: true });
shareLinkSchema.index({ businessId: 1, kind: 1, resourceId: 1, createdAt: -1 });

export type ShareLinkDoc = InferSchemaType<typeof shareLinkSchema> & BaseFields;
export const ShareLink = defineModel<ShareLinkDoc>("ShareLink", shareLinkSchema);
