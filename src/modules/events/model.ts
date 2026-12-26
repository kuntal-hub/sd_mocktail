import { Schema, type Types } from "mongoose";
import type { LocalDate } from "@/core/dates";
import { CATERING_TYPES, type CateringType, type ComponentKey } from "@/core/pricing";
import { basePlugin } from "@/lib/db/base-plugin";
import { defineModel } from "@/lib/db/model";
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
  };
  selection: {
    cateringType: CateringType;
    menu: { sections: MenuSection[] };
    components: { key: ComponentKey; qty: number | null }[];
    services: { serviceId: Types.ObjectId; ruleId: Types.ObjectId | null; qty: number | null }[];
    decoration: { themeId: Types.ObjectId | null };
  };
  /** Only for kind "package" */
  package: OwnPackage | null;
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
    },
    selection: {
      cateringType: { type: String, enum: CATERING_TYPES, required: true },
      menu: { sections: { type: [menuSectionSchema], default: [] } },
      components: { type: [componentFields()], default: [] },
      services: { type: [{ _id: false, ...serviceChoiceFields() }], default: [] },
      decoration: { themeId: { type: Schema.Types.ObjectId, ref: "Theme", default: null } },
    },
    package: { type: ownPackageSchema, default: null },
  },
  { collection: "events" },
);
eventPlanSchema.plugin(basePlugin);
eventPlanSchema.index({ businessId: 1, customerId: 1, status: 1, updatedAt: -1 });
eventPlanSchema.index({ businessId: 1, customerId: 1, draftKey: 1 }, { unique: true });
export const EventPlan = defineModel<EventPlanDoc>("EventPlan", eventPlanSchema);
