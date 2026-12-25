import { Schema, type InferSchemaType } from "mongoose";
import { type BaseFields, basePlugin, l10nField } from "@/lib/db/base-plugin";
import { defineModel } from "@/lib/db/model";
import { DECOR_AREAS } from "./constants";

/** themes (DATA-MODEL §2, §14.8). Real starting data, not demo data; the owner may rewrite all of it. */
const themeSchema = new Schema(
  {
    slug: { type: String, required: true, immutable: true, match: /^[a-z0-9-]+$/ },
    name: { ...l10nField({ required: true }) },
    story: { ...l10nField({ required: true }) },
    palette: {
      type: [{ _id: false, name: { ...l10nField({ required: true }) }, hex: { type: String, required: true, match: /^#[0-9A-F]{6}$/ } }],
      default: [],
    },
    decorIdeas: {
      type: [{ _id: false, area: { type: String, enum: DECOR_AREAS, required: true }, text: { ...l10nField({ required: true }) } }],
      default: [],
    },
    /** Slugs of the service categories that suit this theme. */
    matchingCategories: { type: [String], default: [] },
    order: { type: Number, required: true },
    active: { type: Boolean, default: true },
  },
  { collection: "themes" },
);
themeSchema.plugin(basePlugin);
themeSchema.index({ businessId: 1, slug: 1 }, { unique: true });

export type ThemeDoc = InferSchemaType<typeof themeSchema> & BaseFields;
export const Theme = defineModel<ThemeDoc>("Theme", themeSchema);
