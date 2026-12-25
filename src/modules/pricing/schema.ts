import { z } from "zod";
import { MAX_PRICE_PAISE } from "@/core/pricing";
import { emptyableText, localDate, objectIdString, recordId, requiredText, version } from "@/core/validation";
import { optionalRupees, percentInput, ruleInput } from "./rule-input";

/** A date that may be left empty. */
export const optionalDate = z.union([z.literal(""), localDate]).transform((d) => d || null);

export const datesInOrder = (v: { validFrom: string | null; validTo: string | null }) =>
  !v.validFrom || !v.validTo || v.validFrom <= v.validTo;

export const discountInput = z
  .object({
    id: recordId,
    version,
    nameEn: requiredText(120),
    nameBn: emptyableText(120),
    kind: z.enum(["percent", "fixed"]),
    percent: z.string(),
    amount: z.string(),
    cap: optionalRupees,
    minOrder: optionalRupees,
    validFrom: optionalDate,
    validTo: optionalDate,
    eventTypeIds: z.array(objectIdString).max(50),
    active: z.boolean(),
  })
  .superRefine((v, ctx) => {
    const field = v.kind === "percent" ? "percent" : "amount";
    const parsed = (v.kind === "percent" ? percentInput : optionalRupees).safeParse(v[field]);
    const wrong = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    if (!parsed.success) wrong(field, parsed.error.issues[0]!.message);
    else if (parsed.data === null) wrong(field, "validation.required");
    else if (parsed.data === 0) wrong(field, "validation.zero");
    if (!datesInOrder(v)) wrong("validTo", "pricing.errors.dateOrder");
  })
  .transform(({ percent, amount, ...v }) => ({
    ...v,
    valueBp: v.kind === "percent" ? percentInput.parse(percent) : null,
    valuePaise: v.kind === "fixed" ? optionalRupees.parse(amount) : null,
    cap: v.kind === "percent" ? v.cap : null,
  }));
export type DiscountInput = z.output<typeof discountInput>;
export type DiscountForm = z.input<typeof discountInput>;

/** A list whose every line has an English and a Bengali side. */
export const pairs = (max: number) => z.array(z.object({ en: requiredText(200), bn: emptyableText(200) })).max(max, "validation.tooLong");

export const zoneInput = z.object({
  id: recordId,
  version,
  nameEn: requiredText(120),
  nameBn: emptyableText(120),
  localities: pairs(100),
  pinCodes: z
    .string()
    .max(2000, "validation.tooLong")
    .transform((v) => [...new Set(v.split(/[\s,;]+/).filter(Boolean))])
    .refine((pins) => pins.every((p) => /^[1-9]\d{5}$/.test(p)), "validation.pin"),
  transport: ruleInput,
  showPublicly: z.boolean(),
  active: z.boolean(),
});
export type ZoneInput = z.output<typeof zoneInput>;
export type ZoneForm = z.input<typeof zoneInput>;

export const taxInput = z
  .object({
    version,
    enabled: z.boolean(),
    rate: z.string(),
    pricesIncludeTax: z.boolean(),
    labelEn: emptyableText(40),
    labelBn: emptyableText(40),
  })
  .superRefine((v, ctx) => {
    if (!v.enabled && v.rate.trim() === "") return;
    const parsed = percentInput.safeParse(v.rate);
    if (!parsed.success) ctx.addIssue({ code: "custom", path: ["rate"], message: parsed.error.issues[0]!.message });
    else if (v.enabled && parsed.data === 0) ctx.addIssue({ code: "custom", path: ["rate"], message: "validation.zero" });
  })
  .transform(({ rate, ...v }) => ({ ...v, rateBp: rate.trim() === "" ? 0 : percentInput.parse(rate) }));
export type TaxInput = z.output<typeof taxInput>;
export type TaxForm = z.input<typeof taxInput>;

/** A price after a percentage change must still be one the owner could have typed. */
export const isEnterable = (paise: number) => paise >= 0 && paise <= MAX_PRICE_PAISE;
