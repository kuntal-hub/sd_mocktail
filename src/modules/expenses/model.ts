import { type InferSchemaType, Schema } from "mongoose";
import { EXPENSE_CATEGORIES } from "@/core/finance";
import { PAYMENT_METHODS } from "@/core/payment-methods";
import { type BaseFields, basePlugin, paiseField } from "@/lib/db/base-plugin";
import { financialRecord } from "@/lib/db/financial";
import { defineModel } from "@/lib/db/model";

/**
 * expenses (§16.1, DATA-MODEL §8). What was bought and for how much never changes after saving: a
 * mistake is voided and entered again. Payments are added as they are made, so cash flow knows the
 * day. Vendor payments are never expenses (PAY-07).
 */
const expenseSchema = new Schema(
  {
    number: { type: String, required: true, immutable: true },
    category: { type: String, enum: EXPENSE_CATEGORIES, required: true, immutable: true },
    description: { type: String, required: true, immutable: true },
    amountPaise: { ...paiseField({ required: true }), min: 1, immutable: true },
    date: { type: String, required: true, immutable: true },
    /** Linked from wave 3, when bookings exist. */
    bookingId: { type: Schema.Types.ObjectId, ref: "Booking", default: null },
    /** the owner was told that a vendor of this booking may already cover it, and said it is something else (EXP-04) */
    doubleCountConfirmed: { type: Boolean, default: false },
    notes: { type: String, default: null, immutable: true },
    billAssetId: { type: Schema.Types.ObjectId, ref: "MediaAsset", default: null },
    payments: {
      type: [
        {
          _id: false,
          amountPaise: { ...paiseField({ required: true }), min: 1 },
          date: { type: String, required: true },
          method: { type: String, enum: PAYMENT_METHODS, required: true },
          /** A partner paid this from their own pocket; it is credited to them once (PTR-05). */
          partnerId: { type: Schema.Types.ObjectId, ref: "Partner", default: null },
        },
      ],
      default: [],
    },
    status: { type: String, enum: ["active", "void"], required: true, default: "active" },
    voidReason: { type: String, default: null },
    voidedAt: { type: Date, default: null },
    voidedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { collection: "expenses" },
);
expenseSchema.plugin(basePlugin);
expenseSchema.plugin(financialRecord);
expenseSchema.index({ businessId: 1, number: 1 }, { unique: true });
expenseSchema.index({ businessId: 1, date: -1, _id: -1 });
expenseSchema.index({ businessId: 1, category: 1, date: -1 });
expenseSchema.index({ businessId: 1, bookingId: 1 });

export type ExpenseDoc = InferSchemaType<typeof expenseSchema> & BaseFields;
export const Expense = defineModel<ExpenseDoc>("Expense", expenseSchema);
