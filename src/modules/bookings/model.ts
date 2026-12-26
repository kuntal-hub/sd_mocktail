import { Schema, type InferSchemaType, type Types } from "mongoose";
import { isLocalDate } from "@/core/dates";
import { BOOKING_STATUSES } from "@/core/workflow";
import { type AppendOnlyBaseFields, type BaseFields, basePlugin, l10nField, paiseField } from "@/lib/db/base-plugin";
import { defineModel } from "@/lib/db/model";
import { CHANGE_KINDS } from "./constants";

/** bookings: the case that every enquiry opens and that holds the whole journey (§15.2, DATA-MODEL §6). */
const bookingSchema = new Schema(
  {
    enquiryNumber: { type: String, required: true, immutable: true },
    /** SD-BK-…, given together with the enquiry number */
    bookingNumber: { type: String, default: null },
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", required: true, immutable: true },
    enquiryId: { type: Schema.Types.ObjectId, ref: "Enquiry", required: true, immutable: true },
    locale: { type: String, enum: ["en", "bn"], required: true },
    status: { type: String, enum: BOOKING_STATUSES, required: true },
    statusChangedAt: { type: Date, required: true },
    eventTypeId: { type: Schema.Types.ObjectId, ref: "EventType", default: null },
    /** the event type's name on the day of the enquiry */
    eventName: { ...l10nField() },
    /** calendar day in Asia/Kolkata, YYYY-MM-DD; null while the customer has not fixed it */
    eventDate: { type: String, default: null },
    /** HH:mm local; an end that is not after the start means the next day (D-015) */
    startTime: { type: String, default: null },
    endTime: { type: String, default: null },
    startsAt: { type: Date, default: null },
    endsAt: { type: Date, default: null },
    place: { type: String, default: "" },
    guestCount: { type: Number, default: null, min: 1 },
    zoneId: { type: Schema.Types.ObjectId, ref: "ServiceZone", default: null },
    services: {
      type: [
        {
          _id: false,
          /** the category's slug; for the client's twelve it is also the vendors' service key */
          key: { type: String, required: true },
          serviceId: { type: Schema.Types.ObjectId, ref: "Service", default: null },
          categoryId: { type: Schema.Types.ObjectId, ref: "ServiceCategory", required: true },
          name: { ...l10nField({ required: true }) },
          /** who does it (WF-05); null until the owner has decided */
          fulfilment: { type: String, enum: ["in_house", "vendor", null], default: null },
        },
      ],
      default: [],
    },
    currentQuotationId: { type: Schema.Types.ObjectId, ref: "Quotation", default: null },
    /** the newest revision the customer was sent */
    currentRevisionId: { type: Schema.Types.ObjectId, ref: "QuotationRevision", default: null },
    currentSnapshotId: { type: Schema.Types.ObjectId, ref: "BookingSnapshot", default: null },
    snapshotSeq: { type: Number, default: 0, min: 0 },
    // Copied from the newest snapshot, so lists need not read it. Null before a price is accepted.
    agreedPricePaise: paiseField({ nullable: true }),
    grossPricePaise: paiseField({ nullable: true }),
    discountPaise: paiseField({ nullable: true }),
    taxPaise: paiseField({ nullable: true }),
    advanceRequiredPaise: paiseField({ nullable: true }),
    /** charges outside the quotation, such as a tasting that is not deducted (D-037) */
    fees: {
      type: [
        {
          _id: false,
          key: { type: String, required: true },
          label: { ...l10nField({ required: true }) },
          amountPaise: { ...paiseField({ required: true }), min: 0 },
          /** the payment for it was made void, so it counts no longer; the line stays readable */
          voidedAt: { type: Date, default: null },
        },
      ],
      default: [],
    },
    cancellation: {
      type: new Schema(
        {
          status: { type: String, enum: ["requested", "approved", "declined"], required: true },
          requestedAt: { type: Date, required: true },
          requestedBy: { type: String, enum: ["customer", "owner"], required: true },
          reason: { type: String, required: true },
          /** decided by the owner; 0 is a decision, null means not decided yet */
          chargePaise: paiseField({ nullable: true }),
          decidedAt: { type: Date, default: null },
          decidedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
          /** what the customer reads about the decision */
          note: { type: String, default: null },
        },
        { _id: false },
      ),
      default: null,
    },
    ownerNotes: { type: String, default: null },
    completedAt: { type: Date, default: null },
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
bookingSchema.index({ businessId: 1, enquiryId: 1 });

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

/**
 * bookingSnapshots (WF-06): exactly what was agreed, each time a customer accepts a price. The model
 * refuses every update and delete, so nothing that happens to rates later can reach it.
 */
const bookingSnapshotSchema = new Schema(
  {
    bookingId: { type: Schema.Types.ObjectId, ref: "Booking", required: true },
    seq: { type: Number, required: true, min: 1 },
    quotationRevisionId: { type: Schema.Types.ObjectId, ref: "QuotationRevision", required: true },
    changeRequestId: { type: Schema.Types.ObjectId, ref: "ChangeRequest", default: null },
    acceptedAt: { type: Date, required: true },
    acceptedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    configVersion: { type: String, required: true },
    /** what the customer read: event, menu, lines with rates, totals and terms; not their name or phone */
    document: { type: Schema.Types.Mixed, required: true },
    /** owner only: the cost of each line on that day */
    costs: { type: Schema.Types.Mixed, default: [] },
    grossPaise: paiseField({ required: true }),
    discountPaise: paiseField({ required: true }),
    taxPaise: paiseField({ required: true }),
    agreedPaise: paiseField({ required: true }),
  },
  { collection: "bookingSnapshots" },
);
bookingSnapshotSchema.plugin(basePlugin, { appendOnly: true });
bookingSnapshotSchema.index({ bookingId: 1, seq: 1 }, { unique: true });
export type BookingSnapshotDoc = InferSchemaType<typeof bookingSnapshotSchema> & AppendOnlyBaseFields;
export const BookingSnapshot = defineModel<BookingSnapshotDoc>("BookingSnapshot", bookingSnapshotSchema);

/** changeRequests (IMP-07): what a customer wants changed after a price was accepted. */
const changeRequestSchema = new Schema(
  {
    bookingId: { type: Schema.Types.ObjectId, ref: "Booking", required: true, immutable: true },
    source: { type: String, enum: ["customer", "owner", "rsvp"], required: true, immutable: true },
    kind: { type: String, enum: CHANGE_KINDS, required: true, immutable: true },
    /** the number they ask for, when it is about guests */
    guests: { type: Number, default: null, min: 1, immutable: true },
    note: { type: String, required: true, immutable: true },
    status: { type: String, enum: ["open", "quoted", "accepted", "declined"], required: true, default: "open" },
    /** what the owner wrote when it cannot be done */
    answer: { type: String, default: null },
    quotationRevisionId: { type: Schema.Types.ObjectId, ref: "QuotationRevision", default: null },
  },
  { collection: "changeRequests" },
);
changeRequestSchema.plugin(basePlugin);
changeRequestSchema.index({ businessId: 1, status: 1, createdAt: -1 });
changeRequestSchema.index({ bookingId: 1, createdAt: -1 });
export type ChangeRequestDoc = InferSchemaType<typeof changeRequestSchema> & BaseFields;
export const ChangeRequest = defineModel<ChangeRequestDoc>("ChangeRequest", changeRequestSchema);

/** calendarBlocks (IMP-12): days on which the owner takes no more events. The reason is only for the owner. */
const calendarBlockSchema = new Schema(
  {
    date: { type: String, required: true, validate: isLocalDate },
    reason: { type: String, default: "" },
  },
  { collection: "calendarBlocks" },
);
calendarBlockSchema.plugin(basePlugin);
calendarBlockSchema.index({ businessId: 1, date: 1 }, { unique: true, partialFilterExpression: { archivedAt: null } });
export type CalendarBlockDoc = InferSchemaType<typeof calendarBlockSchema> & BaseFields;
export const CalendarBlock = defineModel<CalendarBlockDoc>("CalendarBlock", calendarBlockSchema);
