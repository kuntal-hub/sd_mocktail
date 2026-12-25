import { z } from "zod";
import { formatINR, type Paise, parseRupees } from "@/core/money";
import { checkSlabs, MAX_COUNT, MAX_PRICE_PAISE, QUANTITY_RULE_TYPES, RULE_TYPES, type RuleType, type SlabProblem } from "@/core/pricing";
import type { StoredRule } from "./rule-fields";

/*
 * The owner's price fields. Everything is typed as text; an empty price stays "missing" (null) and is
 * shown to customers as "Price on Request". It is never turned into 0.
 */

/** Rupees, or empty for "no price yet". */
export const optionalRupees = z
  .string()
  .trim()
  .transform((value, ctx) => {
    if (value === "") return null;
    const paise = parseRupees(value);
    if (paise === null || paise > MAX_PRICE_PAISE) {
      ctx.addIssue({ code: "custom", message: paise === null ? "validation.money" : "validation.tooLarge" });
      return z.NEVER;
    }
    return paise;
  });

/** A whole number from 1, or empty. */
export const optionalCount = z
  .string()
  .trim()
  .regex(/^\d*$/, "validation.wholeNumber")
  .transform((v) => (v === "" ? null : Number(v)))
  .refine((n) => n === null || n >= 1, "validation.zero")
  .refine((n) => n === null || n <= MAX_COUNT, "validation.tooLarge");

/** A percentage with at most two decimals, as basis points. */
export const percentInput = z
  .string()
  .trim()
  .min(1, "validation.required")
  .regex(/^\d{1,3}(\.\d{1,2})?$/, "validation.number")
  .transform((v) => parseRupees(v) ?? 0)
  .refine((bp) => bp <= 10_000, "validation.tooLarge");

/** Which field a wrong range is about, and what to say (messages under pricing.errors). */
export const SLAB_MESSAGES: Record<SlabProblem["problem"], ["min" | "max", string]> = {
  NONE: ["min", "rangeFit"],
  NUMBER: ["max", "rangeOrder"],
  START: ["min", "rangeFit"],
  GAP: ["min", "rangeFit"],
  OVERLAP: ["min", "rangeFit"],
  INVERTED: ["max", "rangeOrder"],
  OPEN_MIDDLE: ["max", "rangeOpen"],
  END: ["max", "rangeOpen"],
};

const tierInput = z.object({ min: optionalCount, max: optionalCount, price: optionalRupees, cost: optionalRupees });

export const usesTiers = (type: RuleType) => type === "QUANTITY_TIERS" || type === "GUEST_TIERS";
export const usesPrice = (type: RuleType) => type !== "ON_REQUEST" && !usesTiers(type);
export const usesQuantityLimits = (type: RuleType) =>
  QUANTITY_RULE_TYPES.includes(type) || type === "PER_PERSON" || type === "PER_PLATE";
export const usesMinimumCharge = (type: RuleType) => type !== "ON_REQUEST" && type !== "CUSTOM" && type !== "FIXED";

export const ruleInput = z
  .object({
    type: z.enum(RULE_TYPES),
    price: optionalRupees,
    cost: optionalRupees,
    perNGuests: optionalCount,
    tiers: z.array(tierInput).max(20),
    minQty: optionalCount,
    maxQty: optionalCount,
    minCharge: optionalRupees,
  })
  .superRefine((r, ctx) => {
    const wrong = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });
    if (r.type === "PER_N_GUESTS" && r.perNGuests === null) wrong(["perNGuests"], "validation.required");
    if (usesQuantityLimits(r.type) && r.minQty && r.maxQty && r.maxQty < r.minQty) wrong(["maxQty"], "pricing.errors.maxBelowMin");
    if (!usesTiers(r.type)) return;
    if (r.tiers.length === 0) wrong(["tiers"], "validation.required");
    r.tiers.forEach((t, i) => t.min === null && wrong(["tiers", i, "min"], "validation.required"));
    if (r.tiers.some((t) => t.min === null)) return;
    for (const p of tierProblems(r.tiers.map((t) => ({ min: t.min!, max: t.max })))) {
      const [field, message] = SLAB_MESSAGES[p.problem];
      wrong(["tiers", p.index, field], `pricing.errors.${message}`);
    }
  })
  .transform((r): StoredRule => {
    // Only what belongs to the chosen type is kept, so a price typed before switching type cannot linger.
    const priced = usesPrice(r.type);
    const limited = usesQuantityLimits(r.type);
    return {
      type: r.type,
      sellingPaise: priced ? r.price : null,
      costPaise: priced ? r.cost : null,
      perNGuests: r.type === "PER_N_GUESTS" ? r.perNGuests : null,
      tiers: usesTiers(r.type)
        ? r.tiers.map((t) => ({ min: t.min!, max: t.max, sellingPaise: t.price, costPaise: t.cost }))
        : [],
      minQty: limited ? r.minQty : null,
      maxQty: limited ? r.maxQty : null,
      minChargePaise: usesMinimumCharge(r.type) ? r.minCharge : null,
    };
  });
export type RuleForm = z.input<typeof ruleInput>;

/** Tiers may start after 1 and may end: outside them the price is on request. Everything else must fit. */
export const tierProblems = (tiers: { min: number; max: number | null }[]) =>
  checkSlabs(tiers).filter((p) => p.problem !== "START" && p.problem !== "END");

export const rupeesText = (paise: Paise | null | undefined): string =>
  paise === null || paise === undefined ? "" : formatINR(paise, { symbol: false });
export const countText = (n: number | null | undefined): string => (n === null || n === undefined ? "" : String(n));
export const percentText = (bp: number | null | undefined): string => (bp === null || bp === undefined ? "" : String(bp / 100));

export const ruleForm = (rule: StoredRule): RuleForm => ({
  type: rule.type,
  price: rupeesText(rule.sellingPaise),
  cost: rupeesText(rule.costPaise),
  perNGuests: countText(rule.perNGuests),
  tiers: rule.tiers.map((t) => ({
    min: String(t.min),
    max: countText(t.max),
    price: rupeesText(t.sellingPaise),
    cost: rupeesText(t.costPaise),
  })),
  minQty: countText(rule.minQty),
  maxQty: countText(rule.maxQty),
  minCharge: rupeesText(rule.minChargePaise),
});
