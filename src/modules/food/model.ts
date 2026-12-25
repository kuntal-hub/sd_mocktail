import { Schema, type Types } from "mongoose";
import type { Paise } from "@/core/money";
import { type BaseFields, basePlugin, l10nField, paiseField } from "@/lib/db/base-plugin";
import { defineModel } from "@/lib/db/model";
import type { L10n } from "@/modules/pricing/model";
import { optionalL10n, ruleSchema, type StoredRule } from "@/modules/pricing/rule-fields";
import { DIETS, type Diet, TIERS, type Tier } from "./constants";

/** menuCategories (FOOD-02). */
export interface MenuCategoryDoc extends BaseFields {
  slug: string;
  name: L10n;
  order: number;
  illustrationKey: string | null;
  active: boolean;
}
const menuCategorySchema = new Schema(
  {
    slug: { type: String, required: true, match: /^[a-z0-9-]+$/ },
    name: { ...l10nField({ required: true }) },
    order: { type: Number, required: true, default: 0 },
    illustrationKey: { type: String, default: null },
    active: { type: Boolean, required: true, default: true },
  },
  { collection: "menuCategories" },
);
menuCategorySchema.plugin(basePlugin);
menuCategorySchema.index({ businessId: 1, slug: 1 }, { unique: true });
export const MenuCategory = defineModel<MenuCategoryDoc>("MenuCategory", menuCategorySchema);

/** menuItems, the dishes (FOOD-01, FOOD-04, MB-01). */
export interface MenuItemDoc extends BaseFields {
  nameEn: string;
  nameBn: string;
  slug: string;
  /** Other spellings to search by, such as "kosha mangsho"; lower case. */
  searchKeywords: string[];
  imageAssetId: Types.ObjectId | null;
  categoryId: Types.ObjectId;
  diet: Diet;
  tier: Tier;
  isLiveCounter: boolean;
  /** How a live counter is charged (D-031). null for every other dish. */
  counterRule: StoredRule | null;
  /** Reference price when a normal dish is sold separately; not part of the plate rate. */
  sellingPaise: Paise | null;
  internalCostPaise: Paise | null;
  /** Premium dishes only: null = Price on Request, 0 = included. */
  premiumSurchargePaise: Paise | null;
  description: L10n;
  available: boolean;
  alternativeIds: Types.ObjectId[];
  countsTowardSlab: boolean;
  active: boolean;
}
const menuItemSchema = new Schema(
  {
    nameEn: { type: String, required: true, trim: true },
    nameBn: { type: String, default: "", trim: true },
    slug: { type: String, required: true, match: /^[a-z0-9-]+$/ },
    searchKeywords: { type: [String], default: [] },
    imageAssetId: { type: Schema.Types.ObjectId, ref: "MediaAsset", default: null },
    categoryId: { type: Schema.Types.ObjectId, ref: "MenuCategory", required: true },
    diet: { type: String, enum: DIETS, required: true },
    tier: { type: String, enum: TIERS, required: true, default: "normal" },
    isLiveCounter: { type: Boolean, required: true, default: false },
    counterRule: { type: ruleSchema, default: null },
    sellingPaise: paiseField({ nullable: true }),
    internalCostPaise: paiseField({ nullable: true }),
    premiumSurchargePaise: paiseField({ nullable: true }),
    description: optionalL10n(),
    available: { type: Boolean, required: true, default: true },
    alternativeIds: { type: [{ type: Schema.Types.ObjectId, ref: "MenuItem" }], default: [] },
    countsTowardSlab: { type: Boolean, required: true, default: true },
    active: { type: Boolean, required: true, default: true },
  },
  { collection: "menuItems" },
);
menuItemSchema.plugin(basePlugin);
menuItemSchema.index({ businessId: 1, slug: 1 }, { unique: true });
menuItemSchema.index({ businessId: 1, active: 1, categoryId: 1 });
export const MenuItem = defineModel<MenuItemDoc>("MenuItem", menuItemSchema);
