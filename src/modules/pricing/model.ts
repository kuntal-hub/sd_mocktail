import { Schema, type Types } from "mongoose";
import type { LocalDate } from "@/core/dates";
import type { Bp, Paise } from "@/core/money";
import { type BaseFields, basePlugin, l10nField, paiseField } from "@/lib/db/base-plugin";
import { defineModel } from "@/lib/db/model";
import { ruleSchema, type StoredRule } from "./rule-fields";

export interface L10n {
  en: string;
  bn?: string;
}

/** discounts (§9.4). Dates are the days on which the offer runs. */
export interface DiscountDoc extends BaseFields {
  name: L10n;
  kind: "percent" | "fixed";
  valueBp: Bp | null;
  valuePaise: Paise | null;
  capPaise: Paise | null;
  minOrderPaise: Paise | null;
  validFrom: LocalDate | null;
  validTo: LocalDate | null;
  eventTypeIds: Types.ObjectId[];
  automatic: boolean;
  active: boolean;
}
const discountSchema = new Schema(
  {
    name: { ...l10nField({ required: true }) },
    kind: { type: String, enum: ["percent", "fixed"], required: true },
    valueBp: { type: Number, default: null, min: 0, max: 10_000 },
    valuePaise: paiseField({ nullable: true }),
    capPaise: paiseField({ nullable: true }),
    minOrderPaise: paiseField({ nullable: true }),
    validFrom: { type: String, default: null },
    validTo: { type: String, default: null },
    eventTypeIds: { type: [{ type: Schema.Types.ObjectId, ref: "EventType" }], default: [] },
    automatic: { type: Boolean, required: true, default: true },
    active: { type: Boolean, required: true, default: true },
  },
  { collection: "discounts" },
);
discountSchema.plugin(basePlugin);
discountSchema.index({ businessId: 1, active: 1, automatic: 1 });
export const Discount = defineModel<DiscountDoc>("Discount", discountSchema);

/** serviceZones (§9.4 location, PUB-12). `transportRule: null` = transport is Price on Request. */
export interface ServiceZoneDoc extends BaseFields {
  slug: string;
  name: L10n;
  localities: L10n[];
  pinCodes: string[];
  transportRule: StoredRule | null;
  showPublicly: boolean;
  order: number;
  active: boolean;
}
const serviceZoneSchema = new Schema(
  {
    slug: { type: String, required: true, match: /^[a-z0-9-]+$/ },
    name: { ...l10nField({ required: true }) },
    localities: { type: [{ _id: false, ...l10nField({ required: true }) }], default: [] },
    pinCodes: { type: [String], default: [] },
    transportRule: { type: ruleSchema, default: null },
    showPublicly: { type: Boolean, required: true, default: false },
    order: { type: Number, required: true, default: 0 },
    active: { type: Boolean, required: true, default: true },
  },
  { collection: "serviceZones" },
);
serviceZoneSchema.plugin(basePlugin);
serviceZoneSchema.index({ businessId: 1, slug: 1 }, { unique: true });
export const ServiceZone = defineModel<ServiceZoneDoc>("ServiceZone", serviceZoneSchema);
