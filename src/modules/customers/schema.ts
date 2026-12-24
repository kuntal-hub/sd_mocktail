import { z } from "zod";
import { objectIdString, phoneIN, requiredText, version } from "@/core/validation";

/** Forms on the customer's own account page (CUS-03). */
export const language = z.enum(["en", "bn"], "validation.required");

export const customerDetails = z.object({
  name: requiredText(100),
  phone: phoneIN,
  locale: language,
  version,
});
export type CustomerDetails = z.output<typeof customerDetails>;

const optionalLine = (max: number) => z.string().trim().max(max, "validation.tooLong");

export const addressForm = z.object({
  /** Empty for a new address. */
  id: z.union([z.literal(""), objectIdString]),
  label: requiredText(40),
  line1: requiredText(200),
  line2: optionalLine(200),
  area: optionalLine(100),
  city: requiredText(100),
  pin: z.string().trim().regex(/^(\d{6})?$/, "validation.pin"),
  isDefault: z.boolean(),
});
export type AddressInput = z.output<typeof addressForm>;

export const emailChoices = z.object({ updates: z.boolean(), reminders: z.boolean() });
export type EmailChoices = z.output<typeof emailChoices>;
