import { Schema, type InferSchemaType } from "mongoose";
import { type BaseFields, basePlugin } from "@/lib/db/base-plugin";
import { defineModel } from "@/lib/db/model";

/**
 * reviews (DATA-MODEL §9, §18.2). `customer` reviews come from a completed booking and their words and
 * ratings can never be changed. `external` ones were told to the owner directly: they need permission,
 * carry the label "Shared with us directly", have no rating and never count in an average (REV-03).
 */
const reviewSchema = new Schema(
  {
    source: { type: String, enum: ["customer", "external"], required: true, immutable: true },
    bookingId: { type: Schema.Types.ObjectId, ref: "Booking", default: null, immutable: true },
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", default: null, immutable: true },
    displayName: { type: String, required: true },
    eventTypeId: { type: Schema.Types.ObjectId, ref: "EventType", default: null },
    overall: { type: Number, min: 1, max: 5, default: null, immutable: true },
    perService: {
      type: [{ _id: false, categoryId: { type: Schema.Types.ObjectId, ref: "ServiceCategory", required: true }, rating: { type: Number, min: 1, max: 5, required: true } }],
      default: [],
      immutable: true,
    },
    text: { type: String, required: true },
    photoAssetIds: { type: [{ type: Schema.Types.ObjectId, ref: "MediaAsset" }], default: [] },
    locale: { type: String, enum: ["en", "bn"], required: true },
    status: { type: String, enum: ["pending", "approved", "hidden"], required: true, default: "pending" },
    featured: { type: Boolean, default: false },
    hiddenReason: { type: String, default: null },
    reply: { text: { type: String, default: null }, at: { type: Date, default: null } },
    external: {
      /** calendar day, YYYY-MM-DD */
      date: { type: String, default: null },
      /** how the person agreed; owner only */
      permissionNote: { type: String, default: null },
    },
  },
  { collection: "reviews" },
);
reviewSchema.plugin(basePlugin);
reviewSchema.index({ businessId: 1, bookingId: 1 }, { unique: true, partialFilterExpression: { bookingId: { $type: "objectId" } } });
reviewSchema.index({ businessId: 1, status: 1, featured: -1, createdAt: -1 });
reviewSchema.index({ businessId: 1, source: 1, status: 1 });

export type ReviewDoc = InferSchemaType<typeof reviewSchema> & BaseFields;
export const Review = defineModel<ReviewDoc>("Review", reviewSchema);
