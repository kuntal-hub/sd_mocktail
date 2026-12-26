import { type InferSchemaType, Schema } from "mongoose";
import { type BaseFields, basePlugin, paiseField } from "@/lib/db/base-plugin";
import { defineModel } from "@/lib/db/model";
import { REWARD_KINDS } from "./constants";

/**
 * referrals (ADM-05): one customer came because of another one. The reward is written down on that day,
 * so a later change of the settings does not change a promise. An approved reward points to the one
 * record that pays it, a commission or a price reduction, so it can count only once.
 */
const referralSchema = new Schema(
  {
    referrerCustomerId: { type: Schema.Types.ObjectId, ref: "Customer", required: true, immutable: true },
    code: { type: String, required: true, immutable: true },
    refereeCustomerId: { type: Schema.Types.ObjectId, ref: "Customer", required: true, immutable: true },
    rewardKind: { type: String, enum: REWARD_KINDS, required: true, immutable: true },
    rewardPaise: { ...paiseField({ required: true }), min: 1, immutable: true },
    status: { type: String, enum: ["pending", "approved", "rejected"], required: true, default: "pending" },
    commissionId: { type: Schema.Types.ObjectId, ref: "Commission", default: null },
    refundId: { type: Schema.Types.ObjectId, ref: "Payment", default: null },
    rejectReason: { type: String, default: null },
    decidedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    decidedAt: { type: Date, default: null },
  },
  { collection: "referrals" },
);
referralSchema.plugin(basePlugin);
referralSchema.index({ businessId: 1, refereeCustomerId: 1 }, { unique: true });
referralSchema.index({ businessId: 1, referrerCustomerId: 1 });
referralSchema.index({ businessId: 1, status: 1, createdAt: -1 });

export type ReferralDoc = InferSchemaType<typeof referralSchema> & BaseFields;
export const Referral = defineModel<ReferralDoc>("Referral", referralSchema);
