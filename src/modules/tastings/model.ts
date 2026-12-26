import { Schema, type InferSchemaType } from "mongoose";
import { TASTING_STATUSES } from "@/core/tastings";
import { type BaseFields, basePlugin, paiseField } from "@/lib/db/base-plugin";
import { defineModel } from "@/lib/db/model";

const slot = { date: { type: String, required: true }, time: { type: String, required: true } };

/** tastingRequests (DATA-MODEL §5, §14.9): a customer comes to try the food before the event. */
const tastingRequestSchema = new Schema(
  {
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", required: true, immutable: true },
    /** the booking it is for; a charge can only be recorded on a booking */
    bookingId: { type: Schema.Types.ObjectId, ref: "Booking", default: null },
    /** null: our own kitchen */
    vendorId: { type: Schema.Types.ObjectId, ref: "Vendor", default: null },
    status: { type: String, enum: TASTING_STATUSES, required: true, default: "requested" },
    /** what the customer asked for or agreed to: this is the time that counts */
    ...slot,
    /** another time that waits for the customer's yes */
    proposed: { type: new Schema(slot, { _id: false }), default: null },
    participants: { type: Number, required: true, min: 1 },
    menuItemIds: { type: [{ type: Schema.Types.ObjectId, ref: "MenuItem" }], default: [] },
    note: { type: String, default: null },
    /** what it costs now; null while nobody has said */
    chargePaise: paiseField({ nullable: true }),
    /** the charge the customer has seen and agreed to */
    agreedChargePaise: paiseField({ nullable: true }),
    /** the charge counts towards the final bill (D-037), as the setting was when they asked */
    deducted: { type: Boolean, required: true },
    /** what the customer reads with the answer */
    decisionNote: { type: String, default: null },
    paymentId: { type: Schema.Types.ObjectId, ref: "Payment", default: null },
  },
  { collection: "tastingRequests" },
);
tastingRequestSchema.plugin(basePlugin);
tastingRequestSchema.index({ businessId: 1, status: 1, date: 1 });
tastingRequestSchema.index({ businessId: 1, customerId: 1, createdAt: -1 });
tastingRequestSchema.index({ businessId: 1, paymentId: 1 }, { partialFilterExpression: { paymentId: { $type: "objectId" } } });

export type TastingDoc = InferSchemaType<typeof tastingRequestSchema> & BaseFields;
export const TastingRequest = defineModel<TastingDoc>("TastingRequest", tastingRequestSchema);