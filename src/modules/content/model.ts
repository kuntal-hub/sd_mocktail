import { Schema, type InferSchemaType } from "mongoose";
import { type BaseFields, basePlugin, l10nField } from "@/lib/db/base-plugin";
import { defineModel } from "@/lib/db/model";
import { BLOCK_KEYS } from "./blocks";

/** siteContent (DATA-MODEL §2, D-022): one row per block, made the first time the owner saves it. */
const siteContentSchema = new Schema(
  {
    key: { type: String, enum: BLOCK_KEYS, required: true, immutable: true },
    heading: { ...l10nField() },
    text: { ...l10nField() },
    items: {
      type: [
        {
          _id: false,
          title: { ...l10nField({ required: true }) },
          text: { ...l10nField() },
          photoAssetId: { type: Schema.Types.ObjectId, ref: "MediaAsset", default: null },
        },
      ],
      default: [],
    },
    /** Policies: when the owner last confirmed the text. Until then the page says it is a draft (PUB-13). */
    reviewedAt: { type: Date, default: null },
  },
  { collection: "siteContent" },
);
siteContentSchema.plugin(basePlugin);
siteContentSchema.index({ businessId: 1, key: 1 }, { unique: true });

export type SiteContentDoc = InferSchemaType<typeof siteContentSchema> & BaseFields;
export const SiteContent = defineModel<SiteContentDoc>("SiteContent", siteContentSchema);
