import { z } from "zod";
import { daysBetween } from "@/core/dates";
import { DOCUMENT_KINDS } from "@/core/media";
import { amountInput } from "@/core/money-form";
import { isPaise } from "@/core/money";
import { SERVICE_KEYS, VENDOR_STATUSES } from "@/core/service-types";
import { DAY_STATES, MAX_DAYS_PER_CHANGE, PHOTO_STATUSES, RATE_UNITS } from "@/core/vendor-work";
import {
  emptyableText,
  localDate,
  objectIdString,
  optionalEmail,
  phoneIN,
  recordId,
  requiredText,
  version,
} from "@/core/validation";

/** What a vendor may change about themselves. */
export const vendorDetails = z.object({
  contactPerson: requiredText(100),
  phone: phoneIN,
  areaNotes: requiredText(500),
  locale: z.enum(["en", "bn"], "validation.required"),
  version,
});
export type VendorDetails = z.output<typeof vendorDetails>;

export const documentForm = z.object({ kind: z.enum(DOCUMENT_KINDS), assetId: objectIdString });

export const areasForm = z.object({ areaNotes: requiredText(500), zoneIds: z.array(objectIdString).max(50, "validation.tooLarge"), version });
export type AreasForm = z.output<typeof areasForm>;

/** One crore rupees: more than any single rate, so a slip of the finger is caught. */
const MAX_RATE_PAISE = 1_00_00_000_00;

/** One line of the rate card. `supersedesId` names the approved rate it would replace, or "" for a new one. */
export const rateForm = z.object({
  supersedesId: recordId,
  serviceKey: z.enum(SERVICE_KEYS, "validation.required"),
  title: requiredText(100),
  unit: z.enum(RATE_UNITS, "validation.required"),
  // The money field gives null while it is empty or not an amount.
  ratePaise: z
    .number({ error: "validation.money" })
    .nullable()
    .transform((paise, ctx): number => {
      if (paise !== null && isPaise(paise) && paise > 0 && paise <= MAX_RATE_PAISE) return paise;
      ctx.addIssue({ code: "custom", message: paise && paise > MAX_RATE_PAISE ? "validation.tooLarge" : "validation.money" });
      return z.NEVER;
    }),
  notes: emptyableText(500),
});
export type RateForm = z.output<typeof rateForm>;

export const servicesForm = z.object({ serviceKeys: z.array(z.enum(SERVICE_KEYS)).min(1, "validation.chooseOne") });

export const photoForm = z.object({
  assetId: objectIdString,
  serviceKey: z.enum(SERVICE_KEYS, "validation.required"),
  captionEn: emptyableText(150),
  captionBn: emptyableText(150),
});
export type PhotoForm = z.output<typeof photoForm>;

/** `state` null takes the vendor's own mark away. */
export const daysForm = z
  .object({ from: localDate, to: localDate, state: z.enum(DAY_STATES).nullable() })
  .refine((d) => d.to >= d.from, { path: ["to"], message: "validation.date" })
  .refine((d) => d.to < d.from || daysBetween(d.from, d.to) < MAX_DAYS_PER_CHANGE, {
    path: ["to"],
    message: "vendor.calendar.tooMany",
  });
export type DaysForm = z.output<typeof daysForm>;

const answer = { to: z.enum(["approved", "rejected"]), reason: emptyableText(500) };
export const rateDecision = z.object({ id: objectIdString, ...answer });
export type RateDecision = z.output<typeof rateDecision>;
export const photoDecision = z.object({ id: objectIdString, from: z.enum(PHOTO_STATUSES), ...answer });
export type PhotoDecision = z.output<typeof photoDecision>;
/** `requestedAt` is the request the owner was looking at; a newer one needs a new look. */
export const servicesDecision = z.object({ vendorId: objectIdString, requestedAt: z.iso.datetime(), ...answer });
export type ServicesDecision = z.output<typeof servicesDecision>;

/** The owner's form for adding or changing a vendor (ADM-02.b). */
export const vendorRecord = z.object({
  id: recordId,
  businessName: requiredText(150),
  contactPerson: requiredText(100),
  phone: phoneIN,
  email: optionalEmail,
  serviceKeys: z.array(z.enum(SERVICE_KEYS)).min(1, "validation.chooseOne"),
  areaNotes: emptyableText(500),
  ownerNotes: emptyableText(5000),
  version,
});
export type VendorRecordInput = z.output<typeof vendorRecord>;

/** What the website says about a vendor (CMP-02). A price that stays empty is "Price on Request". */
export const publicProfile = z
  .object({
    id: objectIdString,
    published: z.boolean(),
    name: emptyableText(100),
    summaryEn: emptyableText(500),
    summaryBn: emptyableText(500),
    prices: z.array(z.object({ serviceKey: z.enum(SERVICE_KEYS), paise: z.null().or(amountInput) })).max(SERVICE_KEYS.length),
    version,
  })
  .refine((v) => !v.published || v.name !== "", { path: ["name"], message: "validation.required" });
export type PublicProfileValues = z.input<typeof publicProfile>;
export type PublicProfileInput = z.output<typeof publicProfile>;

export const featureForm = z.object({ id: objectIdString, featured: z.boolean() });
export type FeatureInput = z.output<typeof featureForm>;

/** `from` is the status the owner was looking at, so a decision never lands on a changed record. */
export const vendorDecision = z.object({
  id: objectIdString,
  from: z.enum(VENDOR_STATUSES),
  to: z.enum(["approved", "rejected", "suspended"]),
  reason: emptyableText(500),
});
export type VendorDecision = z.output<typeof vendorDecision>;
