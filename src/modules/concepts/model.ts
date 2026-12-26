import { Schema, type InferSchemaType } from "mongoose";
import { CONCEPT_SETTINGS, CONCEPT_SOURCES } from "@/core/concepts";
import { type BaseFields, basePlugin } from "@/lib/db/base-plugin";
import { defineModel } from "@/lib/db/model";
import { DECOR_AREAS } from "@/modules/themes/constants";

/**
 * designConcepts (§14.1): a look the customer keeps, in the words of the language they used. It holds
 * no price: what it costs is worked out when it is used in an event.
 */
const designConceptSchema = new Schema(
  {
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", required: true, immutable: true },
    /** how it began; an "assisted" one is always labelled so */
    source: { type: String, enum: CONCEPT_SOURCES, required: true, immutable: true },
    eventTypeId: { type: Schema.Types.ObjectId, ref: "EventType", default: null },
    themeId: { type: Schema.Types.ObjectId, ref: "Theme", default: null },
    setting: { type: String, enum: CONCEPT_SETTINGS, default: "" },
    name: { type: String, required: true },
    story: { type: String, default: "" },
    palette: { type: [{ _id: false, name: { type: String, default: "" }, hex: { type: String, required: true, match: /^#[0-9A-F]{6}$/ } }], default: [] },
    areas: { type: [{ _id: false, area: { type: String, enum: DECOR_AREAS, required: true }, text: { type: String, required: true } }], default: [] },
    menuMood: { type: String, default: "" },
    serviceIds: { type: [{ type: Schema.Types.ObjectId, ref: "Service" }], default: [] },
  },
  { collection: "designConcepts" },
);
designConceptSchema.plugin(basePlugin);
designConceptSchema.index({ businessId: 1, customerId: 1, updatedAt: -1 });

export type DesignConceptDoc = InferSchemaType<typeof designConceptSchema> & BaseFields;
export const DesignConcept = defineModel<DesignConceptDoc>("DesignConcept", designConceptSchema);
