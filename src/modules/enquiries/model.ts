import { Schema, type InferSchemaType } from "mongoose";
import { type BaseFields, basePlugin, l10nField } from "@/lib/db/base-plugin";
import { defineModel } from "@/lib/db/model";
import type { RequestedPlan } from "./requested-plan";

/**
 * enquiries (DATA-MODEL §6, D-011): what the customer asked for, exactly as sent. Nothing in the
 * request changes afterwards; names are copied so later catalogue edits do not rewrite history.
 * Only the contact and the free text can be blanked, when a person asks to be forgotten (SEC-12).
 */
const named = () => ({ slug: { type: String, required: true }, name: { ...l10nField({ required: true }) } });

const words = () => new Schema({ ...l10nField() }, { _id: false });
const counted = () => ({ _id: false, key: { type: String, required: true }, qty: { type: Number, default: null } });

/** The plan behind the request (D-251); requested-plan.ts explains the fields. */
const planSchema = new Schema<RequestedPlan>(
  {
    setting: { type: String, default: null },
    diet: { type: String, default: null },
    startTime: { type: String, default: null },
    endTime: { type: String, default: null },
    zone: { type: words(), default: null },
    catering: {
      type: new Schema(
        {
          type: { type: String, required: true },
          menu: { type: [{ _id: false, title: { type: words(), required: true }, places: { type: [[words()]], default: [] } }], default: [] },
          components: { type: [counted()], default: [] },
        },
        { _id: false },
      ),
      default: null,
    },
    services: {
      type: [{ _id: false, name: { type: words(), required: true }, variant: { type: words(), default: null }, qty: { type: Number, default: null } }],
      default: [],
    },
    undecided: { type: [words()], default: [] },
    package: {
      type: new Schema(
        { packageId: { type: String, required: true }, name: { type: words(), required: true }, revision: { type: Number, required: true } },
        { _id: false },
      ),
      default: null,
    },
    budget: {
      type: new Schema(
        {
          mode: { type: String, required: true },
          minPaise: { type: Number, default: null },
          maxPaise: { type: Number, default: null },
          strict: { type: Boolean, required: true },
        },
        { _id: false },
      ),
      default: null,
    },
    price: {
      type: new Schema(
        {
          status: { type: String, required: true },
          totalPaise: { type: Number, default: null },
          configVersion: { type: String, default: "" },
          lines: {
            type: [
              {
                _id: false,
                id: { type: String, required: true },
                kind: { type: String, required: true },
                name: { type: words(), default: null },
                component: { type: String, default: null },
                amountPaise: { type: Number, default: null },
                qty: { type: Number, default: null },
                unitPaise: { type: Number, default: null },
              },
            ],
            default: [],
          },
        },
        { _id: false },
      ),
      required: true,
    },
    choices: {
      type: new Schema(
        {
          cateringType: { type: String, default: "" },
          menu: {
            type: [{ _id: false, key: { type: String, required: true }, rule: { type: String, required: true }, dishIds: { type: [String], default: [] } }],
            default: [],
          },
          components: { type: [counted()], default: [] },
          services: {
            type: [{ _id: false, serviceId: { type: String, required: true }, ruleId: { type: String, default: "" }, qty: { type: Number, default: null } }],
            default: [],
          },
        },
        { _id: false },
      ),
      required: true,
    },
  } as never,
  { _id: false },
);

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
      /** Only for a request from a builder */
      plan: { type: planSchema, default: null },
    },
    /** The vendors the customer would like (CMP-04); the owner decides who is asked. */
    preferredVendorIds: { type: [{ type: Schema.Types.ObjectId, ref: "Vendor" }], default: [] },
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
