import { Schema, type Types } from "mongoose";
import { CATERING_TYPES, type CateringType } from "@/core/pricing";
import { type BaseFields, basePlugin, l10nField } from "@/lib/db/base-plugin";
import { defineModel } from "@/lib/db/model";
import type { L10n } from "@/modules/pricing/model";
import { optionalL10n } from "@/modules/pricing/rule-fields";
import { MENU_STATUSES, type MenuStatus, SLOT_RULES, type SlotRule } from "./constants";

/** One place on the menu (IMP-03): one dish, a choice of dishes, or dishes served as alternatives. */
export interface MenuSlot {
  key: string;
  rule: SlotRule;
  options: { menuItemId: Types.ObjectId; isDefault: boolean }[];
  note: L10n;
}
export interface MenuSection {
  key: string;
  title: L10n;
  slots: MenuSlot[];
}

/** Used by menu templates here, and by saved menus and packages later. */
export const menuSectionSchema = new Schema(
  {
    key: { type: String, required: true },
    title: { ...l10nField({ required: true }) },
    slots: {
      type: [
        {
          _id: false,
          key: { type: String, required: true },
          rule: { type: String, enum: SLOT_RULES, required: true },
          options: {
            type: [
              {
                _id: false,
                menuItemId: { type: Schema.Types.ObjectId, ref: "MenuItem", required: true },
                isDefault: { type: Boolean, required: true, default: false },
              },
            ],
            default: [],
          },
          note: optionalL10n(),
        },
      ],
      default: [],
    },
  },
  { _id: false, strict: "throw" },
);

/** menuTemplates (MENU-01, MENU-03, MENU-04). Prices come from the dishes and rates, never from here. */
export interface MenuTemplateDoc extends BaseFields {
  slug: string;
  name: L10n;
  description: L10n;
  status: MenuStatus;
  featured: boolean;
  isSample: boolean;
  suggestedCateringType: CateringType | null;
  suggestedGuests: number | null;
  sections: MenuSection[];
}
const menuTemplateSchema = new Schema(
  {
    slug: { type: String, required: true, match: /^[a-z0-9-]+$/ },
    name: { ...l10nField({ required: true }) },
    description: optionalL10n(),
    status: { type: String, enum: MENU_STATUSES, required: true, default: "draft" },
    featured: { type: Boolean, required: true, default: false },
    isSample: { type: Boolean, required: true, default: false },
    suggestedCateringType: { type: String, enum: [...CATERING_TYPES, null], default: null },
    suggestedGuests: { type: Number, default: null, min: 1 },
    sections: { type: [menuSectionSchema], default: [] },
  },
  { collection: "menuTemplates" },
);
menuTemplateSchema.plugin(basePlugin);
menuTemplateSchema.index({ businessId: 1, slug: 1 }, { unique: true });
menuTemplateSchema.index({ businessId: 1, status: 1, featured: 1 });
export const MenuTemplate = defineModel<MenuTemplateDoc>("MenuTemplate", menuTemplateSchema);
