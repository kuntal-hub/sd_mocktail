import { Schema, type InferSchemaType, type Types } from "mongoose";
import type { LocalDate } from "@/core/dates";
import type { Paise } from "@/core/money";
import { type BaseFields, basePlugin, l10nField, paiseField } from "@/lib/db/base-plugin";
import { defineModel } from "@/lib/db/model";
import type { L10n } from "@/modules/pricing/model";
import { optionalL10n, ruleFields, type StoredRule } from "@/modules/pricing/rule-fields";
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
    zoneIds: { type: [{ type: Schema.Types.ObjectId, ref: "ServiceZone" }], default: [] },
    availabilityNote: { ...l10nField() },
    status: { type: String, enum: SERVICE_STATUSES, required: true, default: "draft" },
    featured: { type: Boolean, required: true, default: false },
    popular: { type: Boolean, required: true, default: false },
    order: { type: Number, required: true, default: 0 },
    isAddOn: { type: Boolean, required: true, default: false },
    addOnKind: { type: String, enum: [...ADD_ON_KINDS, null], default: null },
    fulfilment: { type: String, enum: FULFILMENTS, required: true, default: "in_house" },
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

/**
 * servicePricingRules (SRV-04 to SRV-06): the ways one service is priced. Customers may receive the
 * selling price and the additional charge; the internal cost and the vendor rate never leave the owner.
 */
export interface ServicePricingRuleDoc extends BaseFields, Omit<StoredRule, "costPaise"> {
  serviceId: Types.ObjectId;
  /** "" = the service's own name says enough. */
  name: L10n;
  unitLabel: L10n;
  additionalChargesPaise: Paise | null;
  additionalChargesLabel: L10n;
  internalCostPaise: Paise | null;
  vendorRatePaise: Paise | null;
  validFrom: LocalDate | null;
  validTo: LocalDate | null;
  active: boolean;
  /** The service's main price: the one that counts until the customer chooses another. */
  isDefault: boolean;
  /** An extra that can be added to the service (SRV-02 "additional options"), not another way to buy it. */
  isOption: boolean;
}
const servicePricingRuleSchema = new Schema(
  {
    ...ruleFields(),
    serviceId: { type: Schema.Types.ObjectId, ref: "Service", required: true, immutable: true },
    name: optionalL10n(),
    unitLabel: optionalL10n(),
    additionalChargesPaise: paiseField({ nullable: true }),
    additionalChargesLabel: optionalL10n(),
    internalCostPaise: paiseField({ nullable: true }),
    vendorRatePaise: paiseField({ nullable: true }),
    validFrom: { type: String, default: null },
    validTo: { type: String, default: null },
    active: { type: Boolean, required: true, default: true },
    isDefault: { type: Boolean, required: true, default: false },
    isOption: { type: Boolean, required: true, default: false },
  },
  { collection: "servicePricingRules" },
);
servicePricingRuleSchema.plugin(basePlugin);
servicePricingRuleSchema.index({ businessId: 1, serviceId: 1, active: 1 });
export const ServicePricingRule = defineModel<ServicePricingRuleDoc>("ServicePricingRule", servicePricingRuleSchema);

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
