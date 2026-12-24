import { z } from "zod";
import { emptyableText, objectIdString, optionalEmail, phoneIN, recordId, requiredText, version } from "@/core/validation";

/** Forms on the customer's own account page (CUS-03). */
export const language = z.enum(["en", "bn"], "validation.required");

export const customerDetails = z.object({
  name: requiredText(100),
  phone: phoneIN,
  locale: language,
  version,
});
export type CustomerDetails = z.output<typeof customerDetails>;

export const addressForm = z.object({
  /** Empty for a new address. */
  id: recordId,
  label: requiredText(40),
  line1: requiredText(200),
  line2: emptyableText(200),
  area: emptyableText(100),
  city: requiredText(100),
  pin: z.string().trim().regex(/^(\d{6})?$/, "validation.pin"),
  isDefault: z.boolean(),
});
export type AddressInput = z.output<typeof addressForm>;

export const emailChoices = z.object({ updates: z.boolean(), reminders: z.boolean() });
export type EmailChoices = z.output<typeof emailChoices>;

/** The owner's form for adding or changing a customer (ADM-02.a). */
export const customerRecord = z.object({
  id: recordId,
  name: requiredText(100),
  phone: phoneIN,
  email: optionalEmail,
  locale: language,
  ownerNotes: emptyableText(5000),
  version,
});
export type CustomerRecordInput = z.output<typeof customerRecord>;

export const blockForm = z.object({ id: objectIdString, reason: requiredText(500) });
