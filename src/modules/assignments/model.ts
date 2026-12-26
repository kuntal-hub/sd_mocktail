import { type InferSchemaType, Schema } from "mongoose";
import { SERVICE_KEYS } from "@/core/service-types";
import { ASSIGNMENT_STATUSES } from "@/core/workflow";
import { type BaseFields, basePlugin, paiseField } from "@/lib/db/base-plugin";
import { defineModel } from "@/lib/db/model";
import { TRACKER_STEPS } from "./constants";

/**
 * vendorAssignments (WF-07, WF-08, VEN-07): one vendor's work for one booking, from the first question
 * to the finished job. `agreedCostPaise` is written once, when the owner approves a price; the
 * vendor's rate card can change later without touching it.
 */
const assignmentSchema = new Schema(
  {
    bookingId: { type: Schema.Types.ObjectId, ref: "Booking", required: true, immutable: true },
    vendorId: { type: Schema.Types.ObjectId, ref: "Vendor", required: true, immutable: true },
    serviceKeys: { type: [{ type: String, enum: SERVICE_KEYS }], required: true },
    /** copied from the booking, for lists and the calendar */
    eventDate: { type: String, default: null },
    /** what the owner wrote about the work */
    message: { type: String, default: "" },
    status: { type: String, enum: ASSIGNMENT_STATUSES, required: true, default: "requested" },
    requestedAt: { type: Date, required: true },
    respondedAt: { type: Date, default: null },
    rejectReason: { type: String, default: null },
    /** every price the vendor sent; the last one counts (D-019) */
    quotes: {
      type: [
        {
          _id: false,
          rev: { type: Number, required: true },
          amountPaise: { ...paiseField({ required: true }), min: 1 },
          breakdown: [{ _id: false, label: { type: String, required: true }, amountPaise: { ...paiseField({ required: true }), min: 0 } }],
          notes: { type: String, default: "" },
          validUntil: { type: String, default: null },
          submittedAt: { type: Date, required: true },
          status: { type: String, enum: ["submitted", "approved", "declined", "revision_requested"], required: true },
          ownerNote: { type: String, default: null },
        },
      ],
      default: [],
    },
    agreedCostPaise: paiseField({ nullable: true }),
    /** after a cancellation: what the vendor keeps, as the owner settled it (Phase 8) */
    settledCostPaise: paiseField({ nullable: true }),
    allowCustomerPhone: { type: Boolean, default: false },
    cancelReason: { type: String, default: null },
    cancelledAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    completionApprovedAt: { type: Date, default: null },
  },
  { collection: "vendorAssignments" },
);
assignmentSchema.plugin(basePlugin);
assignmentSchema.index({ businessId: 1, vendorId: 1, status: 1, eventDate: 1 });
assignmentSchema.index({ businessId: 1, bookingId: 1 });
assignmentSchema.index({ businessId: 1, status: 1, requestedAt: -1 });
export type VendorAssignmentDoc = InferSchemaType<typeof assignmentSchema> & BaseFields;
export const VendorAssignment = defineModel<VendorAssignmentDoc>("VendorAssignment", assignmentSchema);

/** trackerUpdates (§14.12, VEN-09): what happened around the event, added and never changed. */
const trackerSchema = new Schema(
  {
    bookingId: { type: Schema.Types.ObjectId, ref: "Booking", required: true },
    assignmentId: { type: Schema.Types.ObjectId, ref: "VendorAssignment", default: null },
    step: { type: String, enum: TRACKER_STEPS, required: true },
    /** for the owner; customers see only the step */
    note: { type: String, default: "" },
    photoAssetId: { type: Schema.Types.ObjectId, ref: "MediaAsset", default: null },
    actorUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    actorRole: { type: String, enum: ["vendor", "owner"], required: true },
    at: { type: Date, required: true },
    correctsId: { type: Schema.Types.ObjectId, ref: "TrackerUpdate", default: null },
    correctionReason: { type: String, default: null },
    /** a correction that says: this did not happen */
    withdrawn: { type: Boolean, default: false },
  },
  { collection: "trackerUpdates" },
);
trackerSchema.plugin(basePlugin);
trackerSchema.index({ bookingId: 1, at: 1 });
trackerSchema.index({ assignmentId: 1, at: 1 });
// One report is corrected once; after that its correction can be corrected.
trackerSchema.index({ correctsId: 1 }, { unique: true, partialFilterExpression: { correctsId: { $type: "objectId" } } });
trackerSchema.index({ photoAssetId: 1 }, { partialFilterExpression: { photoAssetId: { $type: "objectId" } } });
export type TrackerUpdateDoc = InferSchemaType<typeof trackerSchema> & BaseFields;
export const TrackerUpdate = defineModel<TrackerUpdateDoc>("TrackerUpdate", trackerSchema);
