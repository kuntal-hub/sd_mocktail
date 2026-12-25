import { z } from "zod";
import { CATERING_TYPES, COMPONENT_KEYS } from "@/core/pricing";
import { emptyableText, objectIdString, recordId, requiredText, version } from "@/core/validation";
import { menuSections } from "@/modules/menus/schema";
import { optionalCount, optionalRupees } from "@/modules/pricing/rule-input";
import { PACKAGE_CATEGORIES, PACKAGE_PARTS, PACKAGE_STATUSES } from "./constants";

const lines = z.array(z.object({ en: requiredText(200), bn: emptyableText(200) })).max(40);
const ids = z.array(objectIdString).max(60);
const once = (list: { serviceId: string }[]) => new Set(list.map((s) => s.serviceId)).size === list.length;

/** The owner's package form (PKG-03, PKG-04). Prices are typed as text; empty means "on request". */
export const packageInput = z
  .object({
    id: recordId,
    version,
    nameEn: requiredText(120),
    nameBn: emptyableText(120),
    descriptionEn: emptyableText(1000),
    descriptionBn: emptyableText(1000),
    category: z.enum(PACKAGE_CATEGORIES),
    eventTypeIds: ids,
    featured: z.boolean(),
    basePrice: optionalRupees,
    specialPerPlate: optionalRupees,
    includedServiceValue: optionalRupees,
    discountIds: ids,
    cateringType: z.enum(CATERING_TYPES),
    guests: optionalCount.refine((n) => n !== null, "validation.required").transform((n) => n ?? 0),
    minGuests: optionalCount,
    maxGuests: optionalCount,
    sections: menuSections,
    components: z.array(z.object({ key: z.enum(COMPONENT_KEYS), qty: optionalCount })).max(COMPONENT_KEYS.length),
    services: z
      .array(z.object({ serviceId: objectIdString, ruleId: recordId, qty: optionalCount, required: z.boolean() }))
      .max(40)
      .refine(once, "validation.invalid"),
    addOnIds: ids,
    inclusions: lines,
    exclusions: lines,
    termsEn: emptyableText(4000),
    termsBn: emptyableText(4000),
    parts: z.object(Object.fromEntries(PACKAGE_PARTS.map((p) => [p, z.boolean()])) as Record<(typeof PACKAGE_PARTS)[number], z.ZodBoolean>),
  })
  .superRefine((v, ctx) => {
    const wrong = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    if (v.minGuests && v.maxGuests && v.maxGuests < v.minGuests) wrong("maxGuests", "pricing.errors.maxBelowMin");
    // Otherwise the unchanged package could not be booked.
    else if (v.guests && v.minGuests && v.guests < v.minGuests) wrong("minGuests", "packages.errors.guestsOutside");
    else if (v.guests && v.maxGuests && v.guests > v.maxGuests) wrong("maxGuests", "packages.errors.guestsOutside");
  });
export type PackageInput = z.output<typeof packageInput>;
export type PackageForm = z.input<typeof packageInput>;

export const packageStatusInput = z.object({ id: objectIdString, status: z.enum(PACKAGE_STATUSES) });
export const packageImageInput = z.object({ packageId: objectIdString, assetId: objectIdString });
