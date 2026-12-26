import { type InferSchemaType, Schema } from "mongoose";
import { PAYMENT_METHODS } from "@/core/payment-methods";
import { type BaseFields, basePlugin, paiseField } from "@/lib/db/base-plugin";
import { financialRecord } from "@/lib/db/financial";
import { defineModel } from "@/lib/db/model";
import { VENDOR_MONEY_TYPES, VENDOR_PAYMENT_KINDS } from "./constants";

/**
 * vendorPayments (PAY-07, PAY-09): money to a vendor for one piece of work, or money they gave back.
 * Never an expense and never partner money. Nothing changes after saving; a mistake is voided.
 */
const vendorPaymentSchema = new Schema(
  {
    number: { type: String, required: true, immutable: true },
    vendorId: { type: Schema.Types.ObjectId, ref: "Vendor", required: true, immutable: true },
    assignmentId: { type: Schema.Types.ObjectId, ref: "VendorAssignment", required: true, immutable: true },
    bookingId: { type: Schema.Types.ObjectId, ref: "Booking", required: true, immutable: true },
    type: { type: String, enum: VENDOR_MONEY_TYPES, required: true, immutable: true },
    /** of a payment; null for money that came back */
    kind: { type: String, enum: [...VENDOR_PAYMENT_KINDS, null], default: null, immutable: true },
    amountPaise: { ...paiseField({ required: true }), min: 1, immutable: true },
    date: { type: String, required: true, immutable: true },
    method: { type: String, enum: PAYMENT_METHODS, required: true, immutable: true },
    ref: { type: String, default: null, immutable: true },
    /** owner only */
    notes: { type: String, default: null, immutable: true },
    status: { type: String, enum: ["recorded", "void"], required: true, default: "recorded" },
    /** the owner was told that this is more than agreed, and confirmed it (PAY-09) */
    overAgreedConfirmed: { type: Boolean, default: false, immutable: true },
    voidReason: { type: String, default: null },
    voidedAt: { type: Date, default: null },
    voidedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { collection: "vendorPayments" },
);
vendorPaymentSchema.plugin(basePlugin);
vendorPaymentSchema.plugin(financialRecord);
vendorPaymentSchema.index({ businessId: 1, number: 1 }, { unique: true });
vendorPaymentSchema.index({ businessId: 1, bookingId: 1 });
vendorPaymentSchema.index({ businessId: 1, vendorId: 1, date: -1, _id: -1 });
vendorPaymentSchema.index({ businessId: 1, date: -1, _id: -1 });

export type VendorPaymentDoc = InferSchemaType<typeof vendorPaymentSchema> & BaseFields;
export const VendorPayment = defineModel<VendorPaymentDoc>("VendorPayment", vendorPaymentSchema);
