import { Schema, type InferSchemaType, type Types } from "mongoose";
import { DEFAULT_LOGO_OPTION } from "@/config/brand";
import { l10nField, paiseField } from "@/lib/db/base-plugin";
import { defineModel } from "@/lib/db/model";

/**
 * businesses (DATA-MODEL §2). One is created by the seed; every other record carries its _id (FUT-01).
 * Contact details start empty: the owner fills them in Business Profile. Nothing is invented.
 */
const businessSchema = new Schema(
  {
    name: { ...l10nField({ required: true }) },
    slug: { type: String, required: true, lowercase: true, trim: true, match: /^[a-z0-9-]+$/ },
    phone: { type: String, default: null },
    whatsapp: { type: String, default: null },
    email: { type: String, default: null, lowercase: true, trim: true },
    address: { ...l10nField() },
    geo: { lat: { type: Number, default: null }, lng: { type: Number, default: null } },
    mapUrl: { type: String, default: null },
    hours: {
      type: [
        {
          _id: false,
          day: { type: Number, min: 0, max: 6, required: true },
          open: { type: String, default: null },
          close: { type: String, default: null },
          closed: { type: Boolean, default: false },
        },
      ],
      default: [],
    },
    social: {
      facebook: { type: String, default: null },
      instagram: { type: String, default: null },
      youtube: { type: String, default: null },
      x: { type: String, default: null },
      linkedin: { type: String, default: null },
    },
    logo: {
      mediaAssetId: { type: Schema.Types.ObjectId, ref: "MediaAsset", default: null },
      option: { type: Number, enum: [1, 2, 3], default: DEFAULT_LOGO_OPTION },
    },
    upiId: { type: String, default: null },
    upiName: { type: String, default: null },
    pricingRevision: { type: Number, default: 0, min: 0 },
    timezone: { type: String, default: "Asia/Kolkata", immutable: true },
    currency: { type: String, default: "INR", immutable: true },
    domains: { type: [String], default: [] },
    version: { type: Number, default: 0, min: 0 },
  },
  { collection: "businesses", timestamps: true, strict: "throw", minimize: false },
);
businessSchema.index({ slug: 1 }, { unique: true });

export type BusinessDoc = InferSchemaType<typeof businessSchema> & { _id: Types.ObjectId };
export const Business = defineModel<BusinessDoc>("Business", businessSchema);

/** settings: one per business (ADM-03). Starting values are reviewed by the owner (D-079). */
const settingsSchema = new Schema(
  {
    businessId: { type: Schema.Types.ObjectId, ref: "Business", required: true, immutable: true },
    quotationValidityDays: { type: Number, default: 7, min: 1, max: 365 },
    defaultAdvancePercentBp: { type: Number, default: 3000, min: 0, max: 10_000 },
    minNoticeDays: { type: Number, default: 3, min: 0, max: 365 },
    maxEventsPerDay: { type: Number, default: null, min: 1 },
    /** the rest of the price is due so many days before the event; 0 is the day itself */
    balanceDueDays: { type: Number, default: 0, min: 0, max: 365 },
    /** printed under every new quotation; the owner may change it for one quotation */
    quotationTerms: { ...l10nField() },
    tax: {
      enabled: { type: Boolean, default: false },
      rateBp: { type: Number, default: 0, min: 0, max: 10_000 },
      pricesIncludeTax: { type: Boolean, default: false },
      label: { ...l10nField() },
    },
    ai: {
      perCustomerPerDay: { type: Number, default: 5, min: 0 },
      globalPerDay: { type: Number, default: 100, min: 0 },
    },
    referral: {
      enabled: { type: Boolean, default: false },
      rewardKind: { type: String, enum: ["discount", "payout"], default: "discount" },
      rewardPaise: paiseField({ nullable: true }),
    },
    tasting: {
      deductFromFinalBill: { type: Boolean, default: false },
      defaultChargePaise: paiseField({ nullable: true }),
    },
    cancellationPolicy: {
      tiers: {
        type: [
          {
            _id: false,
            daysBefore: { type: Number, min: 0, required: true },
            percentBp: { type: Number, min: 0, max: 10_000, required: true },
          },
        ],
        default: [],
      },
      text: { ...l10nField() },
    },
    defaultTimeline: {
      type: [
        {
          _id: false,
          key: { type: String, required: true },
          title: { ...l10nField({ required: true }) },
          daysBefore: { type: Number, required: true },
          autoRule: { type: String, default: null },
        },
      ],
      default: [],
    },
    vendorPhoneShareDefault: { type: Boolean, default: false },
    setupGuide: { dismissed: { type: [String], default: [] } },
    version: { type: Number, default: 0, min: 0 },
  },
  { collection: "settings", timestamps: true, strict: "throw", minimize: false },
);
settingsSchema.index({ businessId: 1 }, { unique: true });

export type SettingsDoc = InferSchemaType<typeof settingsSchema> & { _id: Types.ObjectId };
export const Settings = defineModel<SettingsDoc>("Settings", settingsSchema);
