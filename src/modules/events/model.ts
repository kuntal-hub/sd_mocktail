import { Schema, type Types } from "mongoose";
import type { LocalDate, LocalTime } from "@/core/dates";
import { BUDGET_MODES, type EventBudget } from "@/core/event-budget";
import { CATERING_TYPES, type CateringType, type ComponentKey } from "@/core/pricing";
import { basePlugin } from "@/lib/db/base-plugin";
import { defineModel } from "@/lib/db/model";
import type { PlanDraft } from "@/modules/menus/draft";
import { type MenuSection, menuSectionSchema, type OwnDraftFields, ownDraftFields } from "@/modules/menus/model";
import { componentFields, type PricedParts, pricedPartsFields, serviceChoiceFields } from "@/modules/packages/model";
import { EVENT_KINDS, EVENT_STATUSES, type EventKind, type EventStatus } from "./constants";

/** The customer's own copy of a package (PKG-06). The package itself is never written to. */
export interface OwnPackage {
  packageId: Types.ObjectId;
  /** The package's revision when this copy was made or last refreshed */
  packageRevision: number;
  /** The newest revision the customer has chosen not to take over */
  keptRevision: number;
  copy: PricedParts;
}
const ownPackageSchema = new Schema(
  {
    packageId: { type: Schema.Types.ObjectId, ref: "Package", required: true },
    packageRevision: { type: Number, required: true },
    keptRevision: { type: Number, required: true, default: 0 },
    copy: { type: new Schema(pricedPartsFields(), { _id: false, strict: "throw" }), required: true },
  },
  { _id: false, strict: "throw" },
);

/** events: a customer's plan, from the first draft on. Prices are worked out again every time. */
export interface EventPlanDoc extends OwnDraftFields {
  kind: EventKind;
  title: string;
  status: EventStatus;
  details: {
    eventTypeId: Types.ObjectId | null;
    eventDate: LocalDate | null;
    zoneId: Types.ObjectId | null;
    /** 0 = not given yet */
    guestCount: number;
    specialRequirements: string;
    startTime: LocalTime | null;
    endTime: LocalTime | null;
    venue: string;
    place: string;
    setting: PlanDraft["setting"];
    diet: PlanDraft["diet"];
  };
  /** The customer's own amounts; never a price */
  budget: EventBudget;
  allocations: { categoryId: Types.ObjectId; paise: number }[];
  selection: {
    catering: PlanDraft["catering"];
    categoryIds: Types.ObjectId[];
    /** serviceIds the customer could do without */
    optionalIds: Types.ObjectId[];
    cateringType: CateringType;
    menu: { sections: MenuSection[] };
    components: { key: ComponentKey; qty: number | null }[];
    services: { serviceId: Types.ObjectId; ruleId: Types.ObjectId | null; qty: number | null }[];
    decoration: { themeId: Types.ObjectId | null };
  };
  /** Only for kind "package" */
  package: OwnPackage | null;
  wizardStep: number;
  /** Set when the plan is sent; from then on it does not change (BME-06). */
  submittedAt: Date | null;
  enquiryNumber: string | null;
  bookingId: Types.ObjectId | null;
  /** Family members may also see the budget, the price and what is paid (§14.11). */
  sharedBudget: boolean;
  /** Saved menus the host shows to the family (MB-07). */
  sharedMenuIds: Types.ObjectId[];
  /** The reply address that stands on an invitation; null while there is none. Changing 
once ends the old one. */
  replyLink: { nonce: string; tokenHash: string } | null;
  /** Vendors the customer would like (§14.10); they go along with the enquiry. */
  preferredVendorIds: Types.ObjectId[];
  /** Set with every change to the guest list, so two changes at once wait for each other. */
  guestsChangedAt: Date | null;
}
const eventPlanSchema = new Schema(
  {
    ...ownDraftFields(),
    kind: { type: String, enum: EVENT_KINDS, required: true, immutable: true },
    title: { type: String, default: "", trim: true },
    status: { type: String, enum: EVENT_STATUSES, required: true, default: "draft" },
    details: {
      eventTypeId: { type: Schema.Types.ObjectId, ref: "EventType", default: null },
      eventDate: { type: String, default: null },
      zoneId: { type: Schema.Types.ObjectId, ref: "ServiceZone", default: null },
      guestCount: { type: Number, required: true, default: 0, min: 0 },
      specialRequirements: { type: String, default: "" },
      startTime: { type: String, default: null },
      endTime: { type: String, default: null },
      venue: { type: String, default: "" },
      place: { type: String, default: "" },
      setting: { type: String, enum: ["", "indoor", "outdoor", "both"], default: "" },
      diet: { type: String, enum: ["", "veg", "nonveg", "both"], default: "" },
    },
    budget: {
      mode: { type: String, enum: BUDGET_MODES, default: "" },
      minPaise: { type: Number, default: null, min: 0 },
      maxPaise: { type: Number, default: null, min: 0 },
      strict: { type: Boolean, default: false },
    },
    allocations: {
      type: [{ _id: false, categoryId: { type: Schema.Types.ObjectId, ref: "ServiceCategory", required: true }, paise: { type: Number, required: true, min: 0 } }],
      default: [],
    },
    selection: {
      catering: { type: String, enum: ["required", "open", "none"], required: true, default: "required" },
      categoryIds: { type: [{ type: Schema.Types.ObjectId, ref: "ServiceCategory" }], default: [] },
      optionalIds: { type: [{ type: Schema.Types.ObjectId, ref: "Service" }], default: [] },
      cateringType: { type: String, enum: CATERING_TYPES, required: true },
      menu: { sections: { type: [menuSectionSchema], default: [] } },
      components: { type: [componentFields()], default: [] },
      services: { type: [{ _id: false, ...serviceChoiceFields() }], default: [] },
      decoration: { themeId: { type: Schema.Types.ObjectId, ref: "Theme", default: null } },
    },
    package: { type: ownPackageSchema, default: null },
    wizardStep: { type: Number, default: 1, min: 1, max: 10 },
    submittedAt: { type: Date, default: null },
    enquiryNumber: { type: String, default: null },
    bookingId: { type: Schema.Types.ObjectId, ref: "Booking", default: null },
    sharedBudget: { type: Boolean, default: false },
    sharedMenuIds: { type: [{ type: Schema.Types.ObjectId, ref: "SavedMenu" }], default: [] },
    replyLink: { type: new Schema({ nonce: { type: String, required: true }, tokenHash: { type: String, required: true } }, { _id: false }), default: null },
    preferredVendorIds: { type: [{ type: Schema.Types.ObjectId, ref: "Vendor" }], default: [] },
    guestsChangedAt: { type: Date, default: null },
  },
  { collection: "events" },
);
eventPlanSchema.plugin(basePlugin);
eventPlanSchema.index({ businessId: 1, customerId: 1, status: 1, updatedAt: -1 });
eventPlanSchema.index({ businessId: 1, customerId: 1, draftKey: 1 }, { unique: true });
eventPlanSchema.index({ "replyLink.tokenHash": 1 }, { unique: true, partialFilterExpression: { "replyLink.tokenHash": { $type: "string" } } });
eventPlanSchema.index({ bookingId: 1 });
export const EventPlan = defineModel<EventPlanDoc>("EventPlan", eventPlanSchema);
