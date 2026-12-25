import { Schema, type Types } from "mongoose";
import type { Paise } from "@/core/money";
import { CATERING_TYPES, type CateringType, COMPONENT_KEYS, type ComponentKey } from "@/core/pricing";
import { type BaseFields, basePlugin, l10nField, paiseField } from "@/lib/db/base-plugin";
import { defineModel } from "@/lib/db/model";
import { type MenuSection, menuSectionSchema } from "@/modules/menus/model";
import type { L10n } from "@/modules/pricing/model";
import { optionalL10n } from "@/modules/pricing/rule-fields";
import { PACKAGE_CATEGORIES, PACKAGE_PARTS, PACKAGE_STATUSES, type PackageCategory, type PackagePart, type PackageStatus } from "./constants";

export interface StoredPackageService {
  serviceId: Types.ObjectId;
  /** null = the service's main price */
  ruleId: Types.ObjectId | null;
  qty: number | null;
  required: boolean;
}
/** What the package contains before anybody changes it (§9.6 "base set"). */
export interface BaseSet {
  cateringType: CateringType;
  guestCount: number;
  menu: { sections: MenuSection[] };
  components: { key: ComponentKey; qty: number | null }[];
  services: StoredPackageService[];
}
export type PartRules = Record<PackagePart, boolean>;

/** The parts of a package that decide its price; a customer's copy keeps exactly these (PKG-06). */
export interface PricedParts {
  basePricePaise: Paise | null;
  baseSet: BaseSet;
  /** Special rate minus the normal rate for the base set, per plate (D-033) */
  perPlateOffsetPaise: Paise;
  guestCapacity: { min: number | null; max: number | null };
  customisation: PartRules;
  discountIds: Types.ObjectId[];
}

export const serviceChoiceFields = () => ({
  serviceId: { type: Schema.Types.ObjectId, ref: "Service", required: true },
  ruleId: { type: Schema.Types.ObjectId, ref: "ServicePricingRule", default: null },
  qty: { type: Number, default: null, min: 1 },
});
export const componentFields = () => ({
  _id: false,
  key: { type: String, enum: COMPONENT_KEYS, required: true },
  qty: { type: Number, default: null, min: 1 },
});

const baseSetSchema = new Schema(
  {
    cateringType: { type: String, enum: CATERING_TYPES, required: true },
    guestCount: { type: Number, required: true, min: 1 },
    menu: { sections: { type: [menuSectionSchema], default: [] } },
    components: { type: [componentFields()], default: [] },
    services: { type: [{ _id: false, ...serviceChoiceFields(), required: { type: Boolean, required: true, default: false } }], default: [] },
  },
  { _id: false, strict: "throw" },
);

/** Used by packages and by the copy inside a customer's event. */
export const pricedPartsFields = () => ({
  basePricePaise: paiseField({ nullable: true }),
  baseSet: { type: baseSetSchema, required: true },
  perPlateOffsetPaise: { type: Number, required: true, default: 0, validate: Number.isInteger },
  guestCapacity: { min: { type: Number, default: null, min: 1 }, max: { type: Number, default: null, min: 1 } },
  customisation: Object.fromEntries(PACKAGE_PARTS.map((part) => [part, { type: Boolean, required: true, default: true }])),
  discountIds: { type: [{ type: Schema.Types.ObjectId, ref: "Discount" }], default: [] },
});

/** packages (§10). The special rate and the version it was compared with are the owner's working notes. */
export interface PackageDoc extends BaseFields, PricedParts {
  slug: string;
  name: L10n;
  description: L10n;
  category: PackageCategory;
  eventTypeIds: Types.ObjectId[];
  imageAssetIds: Types.ObjectId[];
  specialPerPlatePaise: Paise | null;
  offsetConfigVersion: string;
  /** What the included services are worth on their own, only to be shown */
  includedServiceValuePaise: Paise | null;
  addOnIds: Types.ObjectId[];
  inclusions: L10n[];
  exclusions: L10n[];
  terms: L10n;
  isCateringBase: boolean;
  status: PackageStatus;
  featured: boolean;
  /** Goes up when something changes that a customer's copy would notice (PKG-06). */
  revision: number;
}
const packageSchema = new Schema(
  {
    ...pricedPartsFields(),
    slug: { type: String, required: true, match: /^[a-z0-9-]+$/ },
    name: { ...l10nField({ required: true }) },
    description: optionalL10n(),
    category: { type: String, enum: PACKAGE_CATEGORIES, required: true },
    eventTypeIds: { type: [{ type: Schema.Types.ObjectId, ref: "EventType" }], default: [] },
    imageAssetIds: { type: [{ type: Schema.Types.ObjectId, ref: "MediaAsset" }], default: [] },
    specialPerPlatePaise: paiseField({ nullable: true }),
    offsetConfigVersion: { type: String, default: "" },
    includedServiceValuePaise: paiseField({ nullable: true }),
    addOnIds: { type: [{ type: Schema.Types.ObjectId, ref: "Service" }], default: [] },
    inclusions: { type: [{ _id: false, ...l10nField({ required: true }) }], default: [] },
    exclusions: { type: [{ _id: false, ...l10nField({ required: true }) }], default: [] },
    terms: optionalL10n(),
    isCateringBase: { type: Boolean, required: true, default: false },
    status: { type: String, enum: PACKAGE_STATUSES, required: true, default: "draft" },
    featured: { type: Boolean, required: true, default: false },
    revision: { type: Number, required: true, default: 1 },
  },
  { collection: "packages" },
);
packageSchema.plugin(basePlugin);
packageSchema.index({ businessId: 1, slug: 1 }, { unique: true });
packageSchema.index({ businessId: 1, status: 1, featured: 1 });
packageSchema.index({ businessId: 1, status: 1, eventTypeIds: 1 });
export const Package = defineModel<PackageDoc>("Package", packageSchema);
