import { Schema, type InferSchemaType } from "mongoose";
import { isLocalDate } from "@/core/dates";
import { DOCUMENT_KINDS } from "@/core/media";
import { SERVICE_KEYS, VENDOR_STATUSES } from "@/core/service-types";
import { DAY_STATES, PHOTO_STATUSES, RATE_STATUSES, RATE_UNITS } from "@/core/vendor-work";
import { type BaseFields, basePlugin, l10nField, paiseField } from "@/lib/db/base-plugin";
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
    /** where they work: zones of the transport prices, and what they wrote themselves (VEN-01) */
    zoneIds: { type: [{ type: Schema.Types.ObjectId, ref: "ServiceZone" }], default: [] },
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
      /** the owner's public "from" prices (IMP-09); never taken from a rate card */
      fromPrices: {
        type: [{ _id: false, serviceKey: { type: String, enum: SERVICE_KEYS, required: true }, paise: { ...paiseField({ required: true }), min: 1 } }],
        default: [],
      },
      featured: { type: Boolean, default: false },
      featuredOrder: { type: Number, default: 0 },
    },
    ownerNotes: { type: String, default: null },
    /** A change of services the vendor asked for; the owner decides (VEN-04). Null when there is none. */
    serviceRequest: {
      type: new Schema(
        {
          serviceKeys: { type: [{ type: String, enum: SERVICE_KEYS }], required: true },
          status: { type: String, enum: ["pending", "rejected"], required: true },
          requestedAt: { type: Date, required: true },
          reason: { type: String, default: null },
        },
        { _id: false },
      ),
      default: null,
    },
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

/**
 * vendorRateCards (VEN-04): what a vendor charges us for a piece of work. Nothing that calculates a
 * customer price may read this collection. A change is a new row that waits for the owner; the
 * approved row stays in force until then.
 */
const vendorRateSchema = new Schema(
  {
    vendorId: { type: Schema.Types.ObjectId, ref: "Vendor", required: true },
    serviceKey: { type: String, enum: SERVICE_KEYS, required: true },
    /** what the rate covers, in the vendor's words */
    title: { type: String, required: true, maxlength: 100 },
    unit: { type: String, enum: RATE_UNITS, required: true },
    ratePaise: paiseField({ required: true }),
    notes: { type: String, default: "", maxlength: 500 },
    status: { type: String, enum: RATE_STATUSES, required: true, default: "pending" },
    supersedesId: { type: Schema.Types.ObjectId, ref: "VendorRateCard", default: null },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    reviewedAt: { type: Date, default: null },
    reason: { type: String, default: null },
  },
  { collection: "vendorRateCards" },
);
vendorRateSchema.plugin(basePlugin);
vendorRateSchema.index({ businessId: 1, status: 1, createdAt: 1 });
vendorRateSchema.index({ businessId: 1, vendorId: 1, status: 1, serviceKey: 1 });
// One change at a time for each approved rate.
vendorRateSchema.index(
  { supersedesId: 1 },
  { unique: true, partialFilterExpression: { status: "pending", supersedesId: { $type: "objectId" } } },
);
export type VendorRateDoc = InferSchemaType<typeof vendorRateSchema> & BaseFields;
export const VendorRateCard = defineModel<VendorRateDoc>("VendorRateCard", vendorRateSchema);

/**
 * vendorAvailability (VEN-05): one row per vendor and marked day. What the vendor said and the work
 * we gave them are kept apart, so taking work away brings back what the vendor had said.
 */
const vendorAvailabilitySchema = new Schema(
  {
    vendorId: { type: Schema.Types.ObjectId, ref: "Vendor", required: true },
    date: { type: String, required: true, validate: isLocalDate },
    manualState: { type: String, enum: [...DAY_STATES, null], default: null },
    assignmentIds: { type: [{ type: Schema.Types.ObjectId }], default: [] },
  },
  { collection: "vendorAvailability" },
);
vendorAvailabilitySchema.plugin(basePlugin);
vendorAvailabilitySchema.index({ vendorId: 1, date: 1 }, { unique: true });
vendorAvailabilitySchema.index({ businessId: 1, date: 1 });
export type VendorAvailabilityDoc = InferSchemaType<typeof vendorAvailabilitySchema> & BaseFields;
export const VendorAvailability = defineModel<VendorAvailabilityDoc>("VendorAvailability", vendorAvailabilitySchema);

/** vendorPortfolioItems (VEN-06): photos of past work, public only while the owner has approved them. */
const vendorPortfolioSchema = new Schema(
  {
    vendorId: { type: Schema.Types.ObjectId, ref: "Vendor", required: true },
    mediaAssetId: { type: Schema.Types.ObjectId, ref: "MediaAsset", required: true },
    serviceKey: { type: String, enum: SERVICE_KEYS, required: true },
    caption: { ...l10nField() },
    status: { type: String, enum: PHOTO_STATUSES, required: true, default: "pending" },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    reviewedAt: { type: Date, default: null },
    reason: { type: String, default: null },
  },
  { collection: "vendorPortfolioItems" },
);
vendorPortfolioSchema.plugin(basePlugin);
vendorPortfolioSchema.index({ businessId: 1, vendorId: 1, status: 1 });
vendorPortfolioSchema.index({ businessId: 1, status: 1, createdAt: 1 });
vendorPortfolioSchema.index({ mediaAssetId: 1 }, { unique: true });
export type VendorPortfolioDoc = InferSchemaType<typeof vendorPortfolioSchema> & BaseFields;
export const VendorPortfolioItem = defineModel<VendorPortfolioDoc>("VendorPortfolioItem", vendorPortfolioSchema);
