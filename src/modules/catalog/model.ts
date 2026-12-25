import { Schema, type InferSchemaType } from "mongoose";
import { type BaseFields, basePlugin, l10nField, paiseField } from "@/lib/db/base-plugin";
import { defineModel } from "@/lib/db/model";
import { ADD_ON_KINDS, FULFILMENTS, SERVICE_STATUSES } from "./constants";

/** serviceCategories (SRV-01). A row with a `parentId` is a subcategory. */
const serviceCategorySchema = new Schema(
  {
    parentId: { type: Schema.Types.ObjectId, ref: "ServiceCategory", default: null },
    slug: { type: String, required: true, lowercase: true, trim: true, match: /^[a-z0-9-]+$/ },
    name: { ...l10nField({ required: true }) },
    summary: { ...l10nField() },
    imageAssetId: { type: Schema.Types.ObjectId, ref: "MediaAsset", default: null },
    illustrationKey: { type: String, default: null },
    order: { type: Number, required: true, default: 0 },
    active: { type: Boolean, required: true, default: true },
  },
  { collection: "serviceCategories" },
);
serviceCategorySchema.plugin(basePlugin);
serviceCategorySchema.index({ businessId: 1, slug: 1 }, { unique: true });
serviceCategorySchema.index({ businessId: 1, parentId: 1, order: 1 });

export type ServiceCategoryDoc = InferSchemaType<typeof serviceCategorySchema> & BaseFields;
export const ServiceCategory = defineModel<ServiceCategoryDoc>("ServiceCategory", serviceCategorySchema);

/** services (SRV-02, SRV-03, SRV-07). Prices are in servicePricingRules, never here. */
const serviceSchema = new Schema(
  {
    categoryId: { type: Schema.Types.ObjectId, ref: "ServiceCategory", required: true },
    subcategoryId: { type: Schema.Types.ObjectId, ref: "ServiceCategory", default: null },
    slug: { type: String, required: true, lowercase: true, trim: true, match: /^[a-z0-9-]+$/ },
    name: { ...l10nField({ required: true }) },
    description: { ...l10nField() },
    details: { ...l10nField() },
    imageAssetIds: { type: [{ type: Schema.Types.ObjectId, ref: "MediaAsset" }], default: [] },
    includedItems: { type: [{ _id: false, ...l10nField({ required: true }) }], default: [] },
    additionalOptions: {
      type: [
        {
          _id: false,
          key: { type: String, required: true },
          name: { ...l10nField({ required: true }) },
          pricingRuleId: { type: Schema.Types.ObjectId, ref: "ServicePricingRule", default: null },
        },
      ],
      default: [],
    },
    zoneIds: { type: [{ type: Schema.Types.ObjectId, ref: "ServiceZone" }], default: [] },
    availabilityNote: { ...l10nField() },
    status: { type: String, enum: SERVICE_STATUSES, required: true, default: "draft" },
    featured: { type: Boolean, required: true, default: false },
    popular: { type: Boolean, required: true, default: false },
    order: { type: Number, required: true, default: 0 },
    isAddOn: { type: Boolean, required: true, default: false },
    addOnKind: { type: String, enum: [...ADD_ON_KINDS, null], default: null },
    fulfilment: { type: String, enum: FULFILMENTS, required: true, default: "in_house" },
    publicFromPricePaise: paiseField({ nullable: true }),
    linkedPackageIds: { type: [{ type: Schema.Types.ObjectId, ref: "Package" }], default: [] },
  },
  { collection: "services" },
);
serviceSchema.plugin(basePlugin);
serviceSchema.index({ businessId: 1, slug: 1 }, { unique: true });
serviceSchema.index({ businessId: 1, categoryId: 1, status: 1, order: 1 });
serviceSchema.index({ businessId: 1, status: 1, featured: 1 });
serviceSchema.index({ businessId: 1, status: 1, popular: 1 });
serviceSchema.index({ businessId: 1, isAddOn: 1, status: 1 });

export type ServiceDoc = InferSchemaType<typeof serviceSchema> & BaseFields;
export const Service = defineModel<ServiceDoc>("Service", serviceSchema);

/** eventTypes (PKG-01). */
const eventTypeSchema = new Schema(
  {
    slug: { type: String, required: true, lowercase: true, trim: true, match: /^[a-z0-9-]+$/ },
    name: { ...l10nField({ required: true }) },
    order: { type: Number, required: true, default: 0 },
    active: { type: Boolean, required: true, default: true },
    illustrationKey: { type: String, default: null },
  },
  { collection: "eventTypes" },
);
eventTypeSchema.plugin(basePlugin);
eventTypeSchema.index({ businessId: 1, slug: 1 }, { unique: true });
eventTypeSchema.index({ businessId: 1, active: 1, order: 1 });

export type EventTypeDoc = InferSchemaType<typeof eventTypeSchema> & BaseFields;
export const EventType = defineModel<EventTypeDoc>("EventType", eventTypeSchema);
