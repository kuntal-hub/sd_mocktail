import { z } from "zod";
import { CATERING_TYPES, COMPONENT_KEYS, MAX_COUNT, MAX_PRICE_PAISE } from "@/core/pricing";
import { SHARE_DAYS } from "@/core/share";
import { emptyableText, objectIdString, requiredText, version } from "@/core/validation";
import { SLOT_RULES } from "@/modules/menus/constants";

const amount = z.number({ error: "validation.money" }).int("validation.money").min(0, "validation.money").max(MAX_PRICE_PAISE, "validation.tooLarge");
const qty = z.number().int("validation.wholeNumber").min(1, "validation.zero").max(MAX_COUNT, "validation.tooLarge").nullable();
const lineId = z.string().min(1).max(200);
const optionalId = z.union([z.literal(""), objectIdString]);

/**
 * What the owner put into a quotation. It holds choices, and the owner's own amounts where they decided
 * one; every other amount is worked out from these on the server, each time. Amounts are paise.
 */
export const quoteInput = z.object({
  /** the price starts from this package (§9.6); "" = everything at the ordinary rates */
  packageId: optionalId.default(""),
  guests: z.number({ error: "validation.number" }).int("validation.wholeNumber").min(1, "validation.zero").max(MAX_COUNT, "validation.tooLarge"),
  cateringType: z.union([z.literal(""), z.enum(CATERING_TYPES)]),
  menu: z
    .array(z.object({ key: z.string().min(1).max(80), rule: z.enum(SLOT_RULES), dishIds: z.array(objectIdString).min(1).max(12) }))
    .max(120, "validation.tooLarge"),
  components: z.array(z.object({ key: z.enum(COMPONENT_KEYS), qty })).max(COMPONENT_KEYS.length),
  services: z.array(z.object({ serviceId: objectIdString, ruleId: optionalId, qty })).max(60, "validation.tooLarge"),
  zoneId: optionalId,
  /** the owner's price for a line, with the reason (QT-02) */
  overrides: z.array(z.object({ lineId, amountPaise: amount, note: requiredText(300) })).max(200),
  lines: z
    .array(z.object({ id: z.string().min(1).max(40), nameEn: requiredText(150), nameBn: emptyableText(150), amountPaise: amount.nullable(), note: emptyableText(300) }))
    .max(40, "validation.tooLarge"),
  discount: z
    .object({
      kind: z.enum(["percent", "fixed"]),
      valueBp: z.number().int().min(1, "validation.zero").max(10_000, "validation.tooLarge").nullable(),
      valuePaise: amount.nullable(),
      nameEn: emptyableText(100),
      nameBn: emptyableText(100),
    })
    .refine((d) => (d.kind === "percent" ? d.valueBp !== null : d.valuePaise !== null), { path: ["valueBp"], message: "validation.required" })
    .nullable(),
  noAutomaticDiscount: z.boolean(),
  /** what a line costs the owner, where the catalogue does not know or is wrong */
  costs: z.array(z.object({ lineId, paise: amount })).max(200),
  advance: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("percent"), bp: z.number().int().min(0).max(10_000, "validation.tooLarge") }),
    z.object({ kind: z.literal("fixed"), paise: amount }),
  ]),
  validDays: z.number({ error: "validation.number" }).int("validation.wholeNumber").min(1, "validation.zero").max(365, "validation.tooLarge"),
  termsEn: emptyableText(5000),
  termsBn: emptyableText(5000),
  message: emptyableText(1500),
}).refine((q) => !q.packageId || q.cateringType !== "", { path: ["cateringType"], message: "validation.required" });
export type QuoteInput = z.output<typeof quoteInput>;

export const draftStart = z.object({ bookingId: objectIdString, changeRequestId: optionalId, packageId: optionalId.default("") });
export const draftSave = z.object({ revisionId: objectIdString, version, input: quoteInput });
export const draftPreview = z.object({ revisionId: objectIdString, input: quoteInput });
export const draftSend = z.object({ revisionId: objectIdString, version, expectedTotalPaise: amount });
export const draftCopy = z.object({ revisionId: objectIdString, bookingId: objectIdString });

export const quotationShare = z.object({ revisionId: objectIdString, days: z.literal(SHARE_DAYS) });

const reason = requiredText(1000);
/** One answer of the customer, given by themselves or told to the owner (then `by` says how). */
export const quotationAnswer = z.discriminatedUnion("action", [
  z.object({ revisionId: objectIdString, action: z.literal("accept") }),
  z.object({ revisionId: objectIdString, action: z.literal("request_changes"), text: reason }),
  /** `close`: they want no other quotation (WF-03) */
  z.object({ revisionId: objectIdString, action: z.literal("reject"), text: reason, close: z.boolean() }),
  z.object({ revisionId: objectIdString, action: z.literal("renew"), text: emptyableText(1000) }),
]);
export type QuotationAnswer = z.output<typeof quotationAnswer>;
