import { Schema, type InferSchemaType } from "mongoose";
import { type BaseFields, basePlugin } from "@/lib/db/base-plugin";
import { defineModel } from "@/lib/db/model";

/** customers (DATA-MODEL §3). `userId` is null until the person registers with the same email (D-012). */
const customerSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    name: { type: String, required: true, trim: true },
    nameLower: { type: String, required: true },
    email: { type: String, default: null, lowercase: true, trim: true },
    phone: { type: String, default: null },
    phoneDigits: { type: String, default: null },
    phoneVerified: { type: Boolean, default: false },
    locale: { type: String, enum: ["en", "bn"], default: "en" },
    addresses: {
      type: [
        {
          label: { type: String, required: true },
          line1: { type: String, required: true },
          line2: { type: String, default: null },
          area: { type: String, default: null },
          city: { type: String, required: true },
          pin: { type: String, default: null },
          isDefault: { type: Boolean, default: false },
        },
      ],
      default: [],
    },
    /** Email types the customer switched off. Codes and security emails are always sent. */
    notificationPrefs: { emailOff: { type: [String], default: [] } },
    referralCode: { type: String },
    referredByCode: { type: String, default: null },
    source: { type: String, enum: ["self", "owner", "quick_quote", "contact"], required: true },
    blockedAt: { type: Date, default: null },
    blockedReason: { type: String, default: null },
    ownerNotes: { type: String, default: null },
    deletionRequestedAt: { type: Date, default: null },
    anonymizedAt: { type: Date, default: null },
  },
  { collection: "customers" },
);
customerSchema.plugin(basePlugin);
customerSchema.index(
  { businessId: 1, userId: 1 },
  { unique: true, partialFilterExpression: { userId: { $type: "objectId" } } },
);
customerSchema.index({ businessId: 1, email: 1 });
customerSchema.index({ businessId: 1, phoneDigits: 1 });
customerSchema.index({ businessId: 1, nameLower: 1 });
customerSchema.index(
  { businessId: 1, referralCode: 1 },
  { unique: true, partialFilterExpression: { referralCode: { $type: "string" } } },
);
customerSchema.index({ businessId: 1, createdAt: -1, _id: -1 });

export type CustomerDoc = InferSchemaType<typeof customerSchema> & BaseFields;
export const Customer = defineModel<CustomerDoc>("Customer", customerSchema);
