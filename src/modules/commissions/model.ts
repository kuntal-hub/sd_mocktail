import { type InferSchemaType, Schema } from "mongoose";
import { COMMISSION_BASES } from "@/core/finance";
import { PAYMENT_METHODS } from "@/core/payment-methods";
import { type BaseFields, basePlugin, paiseField } from "@/lib/db/base-plugin";
import { financialRecord } from "@/lib/db/financial";
import { defineModel } from "@/lib/db/model";
import { COMMISSION_DIRECTIONS } from "./constants";

/**
 * commissions (FIN-03, IMP-06). The amount is worked out once, when it is written down, and then
 * stays: a later price does not change what was promised. A mistake is voided and entered again.
 */
const commissionSchema = new Schema(
  {
    bookingId: { type: Schema.Types.ObjectId, ref: "Booking", required: true, immutable: true },
    direction: { type: String, enum: COMMISSION_DIRECTIONS, required: true, immutable: true },
    /** a vendor from the list, or a person by name */
    vendorId: { type: Schema.Types.ObjectId, ref: "Vendor", default: null, immutable: true },
    partyName: { type: String, required: true, immutable: true },
    basis: { type: String, enum: ["fixed", "percent"], required: true, immutable: true },
    rateBp: { type: Number, default: null, immutable: true },
    base: { type: String, enum: [...COMMISSION_BASES, null], default: null, immutable: true },
    /** what the rate was applied to */
    basePaise: { ...paiseField({ nullable: true }), immutable: true },
    amountPaise: { ...paiseField({ required: true }), min: 1, immutable: true },
    dueDate: { type: String, default: null, immutable: true },
    notes: { type: String, default: null, immutable: true },
    /** the reward this pays, so that it counts once (ADM-05) */
    referralId: { type: Schema.Types.ObjectId, ref: "Referral", default: null, immutable: true },
    status: { type: String, enum: ["due", "paid", "void"], required: true, default: "due" },
    paidOn: { type: String, default: null },
    method: { type: String, enum: [...PAYMENT_METHODS, null], default: null },
    ref: { type: String, default: null },
    voidReason: { type: String, default: null },
    voidedAt: { type: Date, default: null },
    voidedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { collection: "commissions" },
);
commissionSchema.plugin(basePlugin);
commissionSchema.plugin(financialRecord);
commissionSchema.index({ businessId: 1, bookingId: 1 });
commissionSchema.index({ businessId: 1, status: 1, createdAt: -1 });

export type CommissionDoc = InferSchemaType<typeof commissionSchema> & BaseFields;
export const Commission = defineModel<CommissionDoc>("Commission", commissionSchema);
