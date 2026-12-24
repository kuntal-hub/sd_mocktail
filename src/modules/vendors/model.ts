import { Schema, type InferSchemaType } from "mongoose";
import { DOCUMENT_KINDS } from "@/core/media";
import { SERVICE_KEYS, VENDOR_STATUSES } from "@/core/service-types";
import { type BaseFields, basePlugin, l10nField } from "@/lib/db/base-plugin";
import { defineModel } from "@/lib/db/model";

/** vendors (VEN-01, DATA-MODEL §3). A vendor the owner adds by hand has no login until they register. */
const vendorSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    businessName: { type: String, required: true, trim: true },
    businessNameLower: { type: String, required: true },
    contactPerson: { type: String, required: true, trim: true },
    email: { type: String, default: null, lowercase: true, trim: true },
    phone: { type: String, required: true },
    phoneDigits: { type: String, required: true },
    serviceKeys: { type: [{ type: String, enum: SERVICE_KEYS }], default: [] },
    areaNotes: { type: String, default: "" },
    status: { type: String, enum: VENDOR_STATUSES, required: true, default: "pending" },
    statusReason: { type: String, default: null },
    statusChangedAt: { type: Date, default: null },
    statusChangedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    documents: {
      type: [
        {
          mediaAssetId: { type: Schema.Types.ObjectId, ref: "MediaAsset", required: true },
          kind: { type: String, enum: DOCUMENT_KINDS, required: true },
          uploadedAt: { type: Date, required: true },
        },
      ],
      default: [],
    },
    publicProfile: {
      published: { type: Boolean, default: false },
      displayName: { type: String, default: null },
      summary: { ...l10nField() },
      featured: { type: Boolean, default: false },
      featuredOrder: { type: Number, default: 0 },
    },
    ownerNotes: { type: String, default: null },
  },
  { collection: "vendors" },
);
vendorSchema.plugin(basePlugin);
vendorSchema.index(
  { businessId: 1, userId: 1 },
  { unique: true, partialFilterExpression: { userId: { $type: "objectId" } } },
);
vendorSchema.index({ businessId: 1, status: 1, createdAt: -1 });
vendorSchema.index({ businessId: 1, email: 1 });
vendorSchema.index({ businessId: 1, phoneDigits: 1 });
vendorSchema.index({ businessId: 1, businessNameLower: 1 });
vendorSchema.index({
  businessId: 1,
  "publicProfile.published": 1,
  "publicProfile.featured": 1,
  "publicProfile.featuredOrder": 1,
});

export type VendorDoc = InferSchemaType<typeof vendorSchema> & BaseFields;
export const Vendor = defineModel<VendorDoc>("Vendor", vendorSchema);
