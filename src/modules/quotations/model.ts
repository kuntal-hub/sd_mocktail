import { Schema, type InferSchemaType, type Types } from "mongoose";
import type { LineCost } from "@/core/pricing/cost";
import { type BaseFields, basePlugin, paiseField } from "@/lib/db/base-plugin";
import { defineModel } from "@/lib/db/model";
import { type QuotationDocument, REVISION_KINDS, REVISION_STATUSES, type RevisionKind, type RevisionStatus } from "./document";
import type { QuoteInput } from "./schema";

/** quotations (QT-01): one for each booking; what it says is in its revisions. */
const quotationSchema = new Schema(
  {
    bookingId: { type: Schema.Types.ObjectId, ref: "Booking", required: true, immutable: true },
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", required: true, immutable: true },
    quotationNumber: { type: String, required: true, immutable: true },
    lastRevisionNo: { type: Number, required: true, default: 0 },
  },
  { collection: "quotations" },
);
quotationSchema.plugin(basePlugin);
quotationSchema.index({ businessId: 1, quotationNumber: 1 }, { unique: true });
quotationSchema.index({ businessId: 1, bookingId: 1 }, { unique: true });
export type QuotationDoc = InferSchemaType<typeof quotationSchema> & BaseFields;
export const Quotation = defineModel<QuotationDoc>("Quotation", quotationSchema);

/**
 * quotationRevisions (QT-03). A draft holds only the owner's `input`. Sending writes `document`,
 * `costs` and `totalPaise` once; from then on the service changes only what happens to the revision
 * (its status and the customer's answer), never what it says.
 */
export interface QuotationRevisionDoc extends BaseFields {
  quotationId: Types.ObjectId;
  bookingId: Types.ObjectId;
  customerId: Types.ObjectId;
  revisionNo: number;
  displayNumber: string;
  kind: RevisionKind;
  status: RevisionStatus;
  locale: "en" | "bn";
  input: QuoteInput;
  document: QuotationDocument | null;
  /** owner only */
  costs: LineCost[];
  totalPaise: number | null;
  configVersion: string | null;
  /** the last day on which it can be accepted, YYYY-MM-DD in Kolkata */
  validUntil: string | null;
  sentAt: Date | null;
  viewedAt: Date | null;
  respondedAt: Date | null;
  response: { action: "accept" | "reject" | "request_changes" | "renew"; text: string; toldToOwner: boolean } | null;
  changeRequestId: Types.ObjectId | null;
}
const revisionSchema = new Schema(
  {
    quotationId: { type: Schema.Types.ObjectId, ref: "Quotation", required: true, immutable: true },
    bookingId: { type: Schema.Types.ObjectId, ref: "Booking", required: true, immutable: true },
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", required: true, immutable: true },
    revisionNo: { type: Number, required: true, immutable: true },
    displayNumber: { type: String, required: true, immutable: true },
    kind: { type: String, enum: REVISION_KINDS, required: true },
    status: { type: String, enum: REVISION_STATUSES, required: true, default: "draft" },
    locale: { type: String, enum: ["en", "bn"], required: true },
    input: { type: Schema.Types.Mixed, required: true },
    document: { type: Schema.Types.Mixed, default: null },
    costs: { type: Schema.Types.Mixed, default: [] },
    totalPaise: paiseField({ nullable: true }),
    configVersion: { type: String, default: null },
    validUntil: { type: String, default: null },
    sentAt: { type: Date, default: null },
    viewedAt: { type: Date, default: null },
    respondedAt: { type: Date, default: null },
    response: {
      type: new Schema(
        {
          action: { type: String, enum: ["accept", "reject", "request_changes", "renew"], required: true },
          text: { type: String, default: "" },
          /** the customer told the owner, who wrote it down */
          toldToOwner: { type: Boolean, required: true },
        },
        { _id: false },
      ),
      default: null,
    },
    changeRequestId: { type: Schema.Types.ObjectId, ref: "ChangeRequest", default: null },
  },
  { collection: "quotationRevisions" },
);
revisionSchema.plugin(basePlugin);
revisionSchema.index({ quotationId: 1, revisionNo: 1 }, { unique: true });
revisionSchema.index({ businessId: 1, status: 1, validUntil: 1 });
revisionSchema.index({ businessId: 1, createdAt: -1 });
revisionSchema.index({ bookingId: 1, revisionNo: 1 });
// One draft at a time: two tabs that start one together get the same one.
revisionSchema.index({ quotationId: 1 }, { unique: true, partialFilterExpression: { status: "draft" }, name: "one_draft" });
export const QuotationRevision = defineModel<QuotationRevisionDoc>("QuotationRevision", revisionSchema);
