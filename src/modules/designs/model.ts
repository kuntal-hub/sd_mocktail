import { Schema, type InferSchemaType } from "mongoose";
import { CARD_LANGUAGES, COLOR_COUNT, DESIGN_KINDS } from "@/core/designs";
import { type BaseFields, basePlugin } from "@/lib/db/base-plugin";
import { defineModel } from "@/lib/db/model";

/**
 * savedDesigns (CUS-11, §14.3, §14.4). `data` holds the words of the card, checked by `designForm`
 * before it is stored; its shape depends on `kind`.
 */
const savedDesignSchema = new Schema(
  {
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", required: true },
    kind: { type: String, enum: DESIGN_KINDS, required: true },
    templateKey: { type: String, required: true, maxlength: 40 },
    /** which of the template's sets of colours */
    colorSet: { type: Number, required: true, min: 0, max: COLOR_COUNT - 1 },
    language: { type: String, enum: CARD_LANGUAGES, required: true },
    data: { type: Schema.Types.Mixed, required: true },
    photoAssetId: { type: Schema.Types.ObjectId, ref: "MediaAsset", default: null },
    /** an invitation with the reply link of this event on it (§14.4, §14.6) */
    eventId: { type: Schema.Types.ObjectId, ref: "EventPlan", default: null },
  },
  { collection: "savedDesigns" },
);
savedDesignSchema.plugin(basePlugin);
savedDesignSchema.index({ businessId: 1, customerId: 1, kind: 1, updatedAt: -1 });

export type SavedDesignDoc = InferSchemaType<typeof savedDesignSchema> & BaseFields;
export const SavedDesign = defineModel<SavedDesignDoc>("SavedDesign", savedDesignSchema);
