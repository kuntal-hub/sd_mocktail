import { z } from "zod";
import { emptyableText, objectIdString, recordId, requiredText, version } from "@/core/validation";
import { optionalRupees, ruleInput, usesPrice } from "@/modules/pricing/rule-input";
import { datesInOrder, optionalDate, pairs } from "@/modules/pricing/schema";
import { FULFILMENTS } from "./constants";

export const categoryInput = z.object({
  id: recordId,
  /** "" for a main category */
  parentId: recordId,
  version,
  nameEn: requiredText(120),
  nameBn: emptyableText(120),
  summaryEn: emptyableText(300),
  summaryBn: emptyableText(300),
  active: z.boolean(),
});
export type CategoryInput = z.output<typeof categoryInput>;

export const serviceInput = z.object({
  id: recordId,
  version,
  categoryId: z.string().min(1, "validation.required").pipe(objectIdString),
  subcategoryId: recordId,
  nameEn: requiredText(120),
  nameBn: emptyableText(120),
  descriptionEn: emptyableText(500),
  descriptionBn: emptyableText(500),
  detailsEn: emptyableText(5000),
  detailsBn: emptyableText(5000),
  availabilityEn: emptyableText(300),
  availabilityBn: emptyableText(300),
  includedItems: pairs(50),
  zoneIds: z.array(objectIdString).max(100),
  featured: z.boolean(),
  popular: z.boolean(),
  fulfilment: z.enum(FULFILMENTS),
});
export type ServiceInput = z.output<typeof serviceInput>;
export type ServiceForm = z.input<typeof serviceInput>;

export const serviceStatusInput = z.object({ id: objectIdString, status: z.enum(["draft", "active", "archived"]) });

/**
 * One price of a service. `kind` "option" makes it an extra the customer can add to the service;
 * "main" and "other" are ways to buy the service itself.
 */
export const servicePriceInput = z
  .object({
    id: recordId,
    serviceId: objectIdString,
    version,
    kind: z.enum(["main", "other", "option"]),
    nameEn: emptyableText(120),
    nameBn: emptyableText(120),
    unitEn: emptyableText(40),
    unitBn: emptyableText(40),
    rule: ruleInput,
    vendorRate: optionalRupees,
    additional: optionalRupees,
    additionalLabelEn: emptyableText(120),
    additionalLabelBn: emptyableText(120),
    validFrom: optionalDate,
    validTo: optionalDate,
    active: z.boolean(),
  })
  .superRefine((v, ctx) => {
    const wrong = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    if (v.kind !== "main" && v.nameEn === "") wrong("nameEn", "validation.required");
    if (v.kind === "main" && !v.active) wrong("active", "pricing.errors.defaultNeeded");
    if (!datesInOrder(v)) wrong("validTo", "pricing.errors.dateOrder");
  })
  .transform((v) => ({ ...v, vendorRate: usesPrice(v.rule.type) ? v.vendorRate : null }));
export type ServicePriceInput = z.output<typeof servicePriceInput>;
export type ServicePriceForm = z.input<typeof servicePriceInput>;

export const imageInput = z.object({ serviceId: objectIdString, assetId: objectIdString });
