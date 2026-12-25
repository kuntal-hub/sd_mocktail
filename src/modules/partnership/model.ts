import { type InferSchemaType, Schema } from "mongoose";
import { PARTNER_ENTRY_TYPES } from "@/core/finance";
import { PAYMENT_METHODS } from "@/core/payment-methods";
import { type BaseFields, basePlugin, paiseField } from "@/lib/db/base-plugin";
import { financialRecord } from "@/lib/db/financial";
import { defineModel } from "@/lib/db/model";

/**
 * Partnership accounts (§16.4, DATA-MODEL §8). Owner only: nothing from these collections may be in
 * a customer, vendor or public response. No field refers to a vendor payment (PTR-05).
 */

/** partners (PTR-01): records only, partners never sign in. */
const partnerSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    phone: { type: String, default: null },
    email: { type: String, default: null },
    joinedOn: { type: String, required: true },
    active: { type: Boolean, required: true, default: true },
    notes: { type: String, default: null },
    /** Goes up with every change to this partner's ledger; see lockLedger in service.ts. */
    ledgerChanges: { type: Number, default: 0 },
  },
  { collection: "partners" },
);
partnerSchema.plugin(basePlugin);
partnerSchema.index({ businessId: 1, active: 1 });

export type PartnerDoc = InferSchemaType<typeof partnerSchema> & BaseFields;
export const Partner = defineModel<PartnerDoc>("Partner", partnerSchema);

const voidFields = {
  voidReason: { type: String, default: null },
  voidedAt: { type: Date, default: null },
  voidedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
};

const share = {
  _id: false,
  partnerId: { type: Schema.Types.ObjectId, ref: "Partner", required: true },
  percentBp: { type: Number, required: true, min: 1, max: 10_000 },
};

/** partnerShareAgreements (PTR-03): dated, exactly 100%, never changed; a wrong one is voided. */
const agreementSchema = new Schema(
  {
    effectiveFrom: { type: String, required: true },
    shares: { type: [share], required: true },
    note: { type: String, default: null },
    status: { type: String, enum: ["active", "void"], required: true, default: "active" },
    ...voidFields,
  },
  { collection: "partnerShareAgreements" },
);
agreementSchema.plugin(basePlugin);
agreementSchema.plugin(financialRecord);
agreementSchema.index(
  { businessId: 1, effectiveFrom: 1 },
  { unique: true, partialFilterExpression: { status: "active" } },
);

export type PartnerShareAgreementDoc = InferSchemaType<typeof agreementSchema> & BaseFields;
export const PartnerShareAgreement = defineModel<PartnerShareAgreementDoc>("PartnerShareAgreement", agreementSchema);

/** partnerLedger (PTR-02, PTR-05). "in" adds to what the business holds for the partner. */
const ledgerSchema = new Schema(
  {
    partnerId: { type: Schema.Types.ObjectId, ref: "Partner", required: true, immutable: true },
    type: { type: String, enum: PARTNER_ENTRY_TYPES, required: true, immutable: true },
    direction: { type: String, enum: ["in", "out"], required: true, immutable: true },
    amountPaise: { ...paiseField({ required: true }), min: 1, immutable: true },
    date: { type: String, required: true, immutable: true },
    method: { type: String, enum: PAYMENT_METHODS, default: null, immutable: true },
    ref: { type: String, default: null, immutable: true },
    notes: { type: String, default: null, immutable: true },
    /** For an expense the partner paid personally. */
    expenseId: { type: Schema.Types.ObjectId, ref: "Expense", default: null, immutable: true },
    distributionId: { type: Schema.Types.ObjectId, ref: "ProfitDistribution", default: null, immutable: true },
    status: { type: String, enum: ["active", "void"], required: true, default: "active" },
    ...voidFields,
  },
  { collection: "partnerLedger" },
);
ledgerSchema.plugin(basePlugin);
ledgerSchema.plugin(financialRecord);
ledgerSchema.index({ businessId: 1, partnerId: 1, date: -1 });
ledgerSchema.index({ businessId: 1, date: 1 });
ledgerSchema.index({ expenseId: 1 }, { partialFilterExpression: { expenseId: { $type: "objectId" } } });
ledgerSchema.index({ distributionId: 1 }, { partialFilterExpression: { distributionId: { $type: "objectId" } } });

export type PartnerLedgerDoc = InferSchemaType<typeof ledgerSchema> & BaseFields;
export const PartnerLedgerEntry = defineModel<PartnerLedgerDoc>("PartnerLedgerEntry", ledgerSchema);

/** profitDistributions (PTR-04, PTR-06): the figures and shares used are kept as they were then. */
const distributionSchema = new Schema(
  {
    periodFrom: { type: String, required: true, immutable: true },
    periodTo: { type: String, required: true, immutable: true },
    netProfitPaise: { ...paiseField({ required: true }), immutable: true },
    undistributedBeforePaise: { ...paiseField({ required: true }), immutable: true },
    amountPaise: { ...paiseField({ required: true }), min: 1, immutable: true },
    agreementId: { type: Schema.Types.ObjectId, ref: "PartnerShareAgreement", required: true, immutable: true },
    allocations: {
      type: [{ ...share, amountPaise: { ...paiseField({ required: true }), min: 0 } }],
      required: true,
      immutable: true,
    },
    status: { type: String, enum: ["draft", "confirmed", "void"], required: true, default: "draft" },
    exceedsUndistributedAcknowledged: { type: Boolean, default: false },
    confirmedAt: { type: Date, default: null },
    confirmedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    ...voidFields,
  },
  { collection: "profitDistributions" },
);
distributionSchema.plugin(basePlugin);
distributionSchema.plugin(financialRecord);
distributionSchema.index({ businessId: 1, periodTo: -1 });

export type ProfitDistributionDoc = InferSchemaType<typeof distributionSchema> & BaseFields;
export const ProfitDistribution = defineModel<ProfitDistributionDoc>("ProfitDistribution", distributionSchema);
