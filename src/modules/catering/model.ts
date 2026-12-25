import { Schema } from "mongoose";
import type { Paise } from "@/core/money";
import {
  CATERING_TYPES,
  type CateringType,
  COMPONENT_KEYS,
  COMPONENT_MODES,
  type ComponentKey,
  type ComponentMode,
  type Slab,
} from "@/core/pricing";
import { type AppendOnlyBaseFields, basePlugin, paiseField } from "@/lib/db/base-plugin";
import { defineModel } from "@/lib/db/model";
import { ruleSchema, type StoredRule } from "@/modules/pricing/rule-fields";

export interface StoredCell {
  itemSlabKey: string;
  guestSlabKey: string;
  sellingPaise: Paise | null;
  costPaise: Paise | null;
}

export interface StoredTypeConfig {
  enabled: boolean;
  servingMode: "included" | "separate";
  /** Only cells with a price or a cost; every other cell is empty. */
  cells: StoredCell[];
  components: Record<ComponentKey, { mode: ComponentMode; rule: StoredRule }>;
}

/**
 * cateringConfigVersions (§9.2, §9.3). Append-only: saving rates adds a new version, and quotations
 * keep the number of the one they used. The highest `versionNo` is in force.
 */
export interface CateringConfigDoc extends AppendOnlyBaseFields {
  versionNo: number;
  effectiveFrom: Date;
  note: string;
  status: "published";
  itemSlabs: Slab[];
  guestSlabs: Slab[];
  types: Record<CateringType, StoredTypeConfig>;
}

const slabs = {
  type: [
    {
      _id: false,
      key: { type: String, required: true },
      min: { type: Number, required: true, min: 1 },
      max: { type: Number, default: null },
    },
  ],
  required: true,
};
const componentSchema = new Schema(
  { mode: { type: String, enum: COMPONENT_MODES, required: true }, rule: { type: ruleSchema, required: true } },
  { _id: false, strict: "throw" },
);
const typeSchema = new Schema(
  {
    enabled: { type: Boolean, required: true },
    servingMode: { type: String, enum: ["included", "separate"], required: true },
    cells: {
      type: [
        {
          _id: false,
          itemSlabKey: { type: String, required: true },
          guestSlabKey: { type: String, required: true },
          sellingPaise: paiseField({ nullable: true }),
          costPaise: paiseField({ nullable: true }),
        },
      ],
      default: [],
    },
    components: Object.fromEntries(COMPONENT_KEYS.map((key) => [key, { type: componentSchema, required: true }])),
  },
  { _id: false, strict: "throw" },
);

const cateringConfigSchema = new Schema(
  {
    versionNo: { type: Number, required: true, min: 1 },
    effectiveFrom: { type: Date, required: true },
    note: { type: String, default: "", maxlength: 300 },
    status: { type: String, enum: ["published"], required: true, default: "published" },
    itemSlabs: slabs,
    guestSlabs: slabs,
    types: Object.fromEntries(CATERING_TYPES.map((type) => [type, { type: typeSchema, required: true }])),
  },
  { collection: "cateringConfigVersions" },
);
cateringConfigSchema.plugin(basePlugin, { appendOnly: true });
cateringConfigSchema.index({ businessId: 1, versionNo: 1 }, { unique: true });
cateringConfigSchema.index({ businessId: 1, effectiveFrom: 1 });

export const CateringConfigVersion = defineModel<CateringConfigDoc>("CateringConfigVersion", cateringConfigSchema);
