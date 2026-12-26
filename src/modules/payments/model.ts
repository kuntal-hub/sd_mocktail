import { type InferSchemaType, Schema } from "mongoose";
import { PAYMENT_METHODS } from "@/core/payment-methods";
import { type BaseFields, basePlugin, paiseField } from "@/lib/db/base-plugin";
import { financialRecord } from "@/lib/db/financial";
import { defineModel } from "@/lib/db/model";
import { PAYMENT_KINDS, REFUND_KINDS } from "./constants";

/**
 * payments (PAY-01 to PAY-08, D-018): money from a customer, and later refunds to one. Only
 * `verified` rows count anywhere. How much, when and for which booking never changes after saving;
 * a mistake is voided with a reason. What a customer sends in waits (`awaiting_verification`) until the
 * owner verifies or rejects it. A refund that waits is a price reduction without money going back.
 */
const paymentSchema = new Schema(
  {
    bookingId: { type: Schema.Types.ObjectId, ref: "Booking", required: true, immutable: true },
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", required: true, immutable: true },
    type: { type: String, enum: ["payment", "refund"], required: true, immutable: true },
    /** of a payment */
    kind: { type: String, enum: [...PAYMENT_KINDS, null], default: null, immutable: true },
    /** of a refund */
    refundKind: { type: String, enum: [...REFUND_KINDS, null], default: null, immutable: true },
    amountPaise: { ...paiseField({ required: true }), min: 1, immutable: true },
    date: { type: String, required: true, immutable: true },
    method: { type: String, enum: PAYMENT_METHODS, required: true, immutable: true },
    upiRef: { type: String, default: null, immutable: true },
    /** letters and digits only, for finding the same reference typed differently (PAY-04) */
    upiRefNormalized: { type: String, default: null, immutable: true },
    txnRef: { type: String, default: null, immutable: true },
    status: { type: String, enum: ["awaiting_verification", "verified", "rejected", "void"], required: true },
    proofAssetId: { type: Schema.Types.ObjectId, ref: "MediaAsset", default: null },
    /** owner only */
    notes: { type: String, default: null },
    reason: { type: String, default: null },
    submittedBy: { type: String, enum: ["customer", "owner"], required: true, immutable: true },
    /** names one sending of the customer's form, so sending it twice is one payment */
    submissionKey: { type: String, default: null, immutable: true },
    verifiedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    verifiedAt: { type: Date, default: null },
    rejectReason: { type: String, default: null },
    voidReason: { type: String, default: null },
    voidedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    voidedAt: { type: Date, default: null },
    /** SD-RC-…, given when a payment is verified (PAY-05) */
    receiptNumber: { type: String, default: null },
    overpaymentConfirmed: { type: Boolean, default: false },
  },
  { collection: "payments" },
);
paymentSchema.plugin(basePlugin);
paymentSchema.plugin(financialRecord);
paymentSchema.index({ businessId: 1, bookingId: 1, status: 1 });
paymentSchema.index({ businessId: 1, status: 1, createdAt: -1 });
paymentSchema.index({ businessId: 1, upiRefNormalized: 1 });
paymentSchema.index({ businessId: 1, date: -1, _id: -1 });
paymentSchema.index({ businessId: 1, receiptNumber: 1 }, { unique: true, partialFilterExpression: { receiptNumber: { $type: "string" } } });

export type PaymentDoc = InferSchemaType<typeof paymentSchema> & BaseFields;
export const Payment = defineModel<PaymentDoc>("Payment", paymentSchema);
