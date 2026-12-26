import { Schema, type InferSchemaType } from "mongoose";
import { type BaseFields, basePlugin, l10nField } from "@/lib/db/base-plugin";
import { defineModel } from "@/lib/db/model";

/**
 * enquiries (DATA-MODEL §6, D-011): what the customer asked for, exactly as sent. Nothing in the
 * request changes afterwards; names are copied so later catalogue edits do not rewrite history.
 * Only the contact and the free text can be blanked, when a person asks to be forgotten (SEC-12).
 */
const named = () => ({ slug: { type: String, required: true }, name: { ...l10nField({ required: true }) } });

const enquirySchema = new Schema(
  {
    enquiryNumber: { type: String, required: true, immutable: true },
    source: { type: String, enum: ["wizard", "package", "catering", "single_service", "quick_quote", "owner"], required: true, immutable: true },
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", required: true, immutable: true },
    contact: {
      name: { type: String, required: true },
      phone: { type: String, default: null },
      email: { type: String, default: null },
    },
    locale: { type: String, enum: ["en", "bn"], required: true, immutable: true },
    request: {
      eventType: { type: new Schema(named(), { _id: false }), required: true },
      /** YYYY-MM-DD, or null when the date is not fixed yet */
      eventDate: { type: String, default: null },
      place: { type: String, required: true },
      guestCount: { type: Number, required: true, min: 1 },
      categories: { type: [new Schema(named(), { _id: false })], default: [] },
      service: { type: new Schema(named(), { _id: false }), default: null },
      theme: { type: new Schema(named(), { _id: false }), default: null },
      dishes: { type: [new Schema({ ...l10nField({ required: true }) }, { _id: false })], default: [] },
      message: { type: String, default: null },
    },
    submittedAt: { type: Date, required: true, immutable: true },
  },
  { collection: "enquiries" },
);
enquirySchema.plugin(basePlugin);
enquirySchema.index({ businessId: 1, enquiryNumber: 1 }, { unique: true });
enquirySchema.index({ businessId: 1, submittedAt: -1 });
enquirySchema.index({ businessId: 1, customerId: 1 });

export type EnquiryDoc = InferSchemaType<typeof enquirySchema> & BaseFields;
export const Enquiry = defineModel<EnquiryDoc>("Enquiry", enquirySchema);

/** contactMessages (PUB-11, DATA-MODEL §10). */
const contactMessageSchema = new Schema(
  {
    name: { type: String, required: true },
    phone: { type: String, required: true },
    email: { type: String, default: null },
    message: { type: String, required: true },
    locale: { type: String, enum: ["en", "bn"], required: true },
    status: { type: String, enum: ["new", "read", "archived"], required: true, default: "new" },
    /** salted hash, to spot one sender behind many messages; never the address itself */
    ipHash: { type: String, default: null },
  },
  { collection: "contactMessages" },
);
contactMessageSchema.plugin(basePlugin);
contactMessageSchema.index({ businessId: 1, status: 1, createdAt: -1 });

export type ContactMessageDoc = InferSchemaType<typeof contactMessageSchema> & BaseFields;
export const ContactMessage = defineModel<ContactMessageDoc>("ContactMessage", contactMessageSchema);
