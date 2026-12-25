import { Schema } from "mongoose";
import type { Paise } from "@/core/money";
import { type PriceRule, RULE_TYPES, type RuleType } from "@/core/pricing";
import { paiseField } from "@/lib/db/base-plugin";

/**
 * How a price rule is stored, wherever it is used: services, catering extras, live counters and
 * transport zones. `costPaise` is the owner's own cost and never leaves the server (SRV-05).
 */
export interface StoredTier {
  min: number;
  max: number | null;
  sellingPaise: Paise | null;
  costPaise: Paise | null;
}

export interface StoredRule {
  type: RuleType;
  sellingPaise: Paise | null;
  costPaise: Paise | null;
  perNGuests: number | null;
  tiers: StoredTier[];
  minQty: number | null;
  maxQty: number | null;
  minChargePaise: Paise | null;
}

export const EMPTY_RULE: StoredRule = {
  type: "ON_REQUEST",
  sellingPaise: null,
  costPaise: null,
  perNGuests: null,
  tiers: [],
  minQty: null,
  maxQty: null,
  minChargePaise: null,
};

/** Text that may be missing in both languages. Stored as "" then, so it is always there to read. */
export const optionalL10n = () => ({
  en: { type: String, trim: true, default: "" },
  bn: { type: String, trim: true, default: "" },
});

const tierSchema = new Schema(
  {
    min: { type: Number, required: true, min: 1 },
    max: { type: Number, default: null },
    sellingPaise: paiseField({ nullable: true }),
    costPaise: paiseField({ nullable: true }),
  },
  { _id: false, strict: "throw" },
);

/** Fields shared by every stored rule; servicePricingRules adds its own around them. */
export const ruleFields = () => ({
  type: { type: String, enum: RULE_TYPES, required: true },
  sellingPaise: paiseField({ nullable: true }),
  perNGuests: { type: Number, default: null, min: 1 },
  tiers: { type: [tierSchema], default: [] },
  minQty: { type: Number, default: null, min: 1 },
  maxQty: { type: Number, default: null, min: 1 },
  minChargePaise: paiseField({ nullable: true }),
});

export const ruleSchema = new Schema(
  { ...ruleFields(), costPaise: paiseField({ nullable: true }) },
  { _id: false, strict: "throw" },
);

/** The two views of a rule: what customers pay, or what it costs the business. */
export type Side = "price" | "cost";

/** For the engine. Fields are listed by hand, so a cost can only come out on the "cost" side (SEC-03). */
export function engineRule(
  rule: Pick<StoredRule, "type" | "perNGuests" | "tiers" | "minQty" | "maxQty" | "minChargePaise">,
  side: Side,
  amountPaise: Paise | null,
): PriceRule {
  return {
    type: rule.type,
    sellingPaise: amountPaise,
    perNGuests: rule.perNGuests,
    tiers: rule.tiers.map((t) => ({ min: t.min, max: t.max, sellingPaise: side === "price" ? t.sellingPaise : t.costPaise })),
    minQty: rule.minQty,
    maxQty: rule.maxQty,
    minChargePaise: side === "price" ? rule.minChargePaise : null,
  };
}

export const storedRuleFor = (rule: StoredRule, side: Side): PriceRule =>
  engineRule(rule, side, side === "price" ? rule.sellingPaise : rule.costPaise);
