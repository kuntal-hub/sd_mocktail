import { Schema, type InferSchemaType, type Types } from "mongoose";
import { BOOKING_STATUSES } from "@/core/workflow";
import { type BaseFields, basePlugin, l10nField } from "@/lib/db/base-plugin";
import { defineModel } from "@/lib/db/model";

/**
 * bookings: the case that every enquiry opens (DATA-MODEL §6, D-073). Phase 3 has only the fields a
 * quick quote fills in; Phases 6 and 7 add the event, quotation and price fields to this schema.
 */
const bookingSchema = new Schema(
  {
    enquiryNumber: { type: String, required: true, immutable: true },
    /** SD-BK-…, given when the booking is confirmed */
    bookingNumber: { type: String, default: null },
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", required: true, immutable: true },
    enquiryId: { type: Schema.Types.ObjectId, ref: "Enquiry", required: true, immutable: true },
    locale: { type: String, enum: ["en", "bn"], required: true },
    status: { type: String, enum: BOOKING_STATUSES, required: true },
    statusChangedAt: { type: Date, required: true },
    eventTypeId: { type: Schema.Types.ObjectId, ref: "EventType", default: null },
    /** calendar day in Asia/Kolkata, YYYY-MM-DD; null while the customer has not fixed it */
    eventDate: { type: String, default: null },
    guestCount: { type: Number, default: null, min: 1 },
    services: {
      type: [
        {
          _id: false,
          key: { type: String, required: true },
          serviceId: { type: Schema.Types.ObjectId, ref: "Service", default: null },
          categoryId: { type: Schema.Types.ObjectId, ref: "ServiceCategory", required: true },
          name: { ...l10nField({ required: true }) },
        },
      ],
      default: [],
    },
    /** the owner has not opened it yet */
    ownerUnread: { type: Boolean, default: true },
  },
  { collection: "bookings" },
);
bookingSchema.plugin(basePlugin);
bookingSchema.index({ businessId: 1, enquiryNumber: 1 }, { unique: true });
bookingSchema.index({ businessId: 1, bookingNumber: 1 }, { unique: true, partialFilterExpression: { bookingNumber: { $type: "string" } } });
bookingSchema.index({ businessId: 1, status: 1, eventDate: 1 });
bookingSchema.index({ businessId: 1, customerId: 1, createdAt: -1 });
bookingSchema.index({ businessId: 1, eventDate: 1 });

export type BookingDoc = InferSchemaType<typeof bookingSchema> & BaseFields;
export const Booking = defineModel<BookingDoc>("Booking", bookingSchema);

/** statusHistory: append-only (WF-02). One row for every step a booking takes. */
const statusHistorySchema = new Schema(
  {
    businessId: { type: Schema.Types.ObjectId, ref: "Business", required: true, immutable: true },
    bookingId: { type: Schema.Types.ObjectId, ref: "Booking", required: true, immutable: true },
    from: { type: String, enum: BOOKING_STATUSES, required: true, immutable: true },
    to: { type: String, enum: BOOKING_STATUSES, required: true, immutable: true },
    actorUserId: { type: Schema.Types.ObjectId, ref: "User", default: null, immutable: true },
    actorRole: { type: String, enum: ["customer", "owner", "vendor", "system"], required: true, immutable: true },
    note: { type: String, default: null, immutable: true },
    isCorrection: { type: Boolean, default: false, immutable: true },
    at: { type: Date, required: true, immutable: true },
  },
  { collection: "statusHistory", strict: "throw" },
);
statusHistorySchema.index({ bookingId: 1, at: 1 });

export type StatusHistoryDoc = InferSchemaType<typeof statusHistorySchema> & { _id: Types.ObjectId };
export const StatusHistory = defineModel<StatusHistoryDoc>("StatusHistory", statusHistorySchema);
