import { z } from "zod";
import { isLocalDate, toLocalDate } from "@/core/dates";
import { emptyableText, objectIdString, optionalEmail, phoneIN, requiredText, wholeNumber } from "@/core/validation";
import { PLATE_KEYS } from "./plate";

/** People need longer than this to read and fill a form; scripts do not (PUB-20). */
export const MIN_FILL_MS = 2500;

/**
 * Hidden checks on every public form (PUB-20). `website` is a field no person sees; `elapsedMs` is
 * how long the form was open; `key` makes a repeated send return the first result (IMP-15).
 */
const botChecks = {
  website: z.string().max(0, "enquiry.errors.robot"),
  elapsedMs: z.number().min(MIN_FILL_MS, "enquiry.errors.tooFast"),
  key: z.uuid("validation.invalid"),
};
const slug = z.string().regex(/^[a-z0-9-]{1,80}$/, "validation.invalid");
const locale = z.enum(["en", "bn"]);

/** PUB-14: event type, date, location, guests, services, name, phone, email. */
export const quickQuoteForm = z.object({
  eventType: slug.or(z.literal("")).refine((v) => v !== "", "validation.chooseOne"),
  /** may be empty: many families ask before the date is fixed */
  date: z
    .string()
    .refine((v) => v === "" || isLocalDate(v), "validation.date")
    .refine((v) => v === "" || v >= toLocalDate(new Date()), "enquiry.errors.pastDate"),
  place: requiredText(200),
  guests: wholeNumber(1, 100_000),
  services: z.array(slug).min(1, "validation.chooseOne").max(30, "validation.tooLarge"),
  /** the service, theme or dishes the visitor came from; shown on the form, so nothing is sent unseen */
  service: slug.or(z.literal("")),
  theme: slug.or(z.literal("")),
  dishes: z.array(z.enum(PLATE_KEYS)).max(PLATE_KEYS.length),
  message: emptyableText(1500),
  name: requiredText(100),
  phone: phoneIN,
  email: optionalEmail,
  locale,
  ...botChecks,
});
export type QuickQuoteValues = z.input<typeof quickQuoteForm>;
export type QuickQuoteInput = z.output<typeof quickQuoteForm>;

/** PUB-11. One way to answer is enough: the phone number. */
export const contactForm = z.object({
  name: requiredText(100),
  phone: phoneIN,
  email: optionalEmail,
  message: requiredText(2000),
  locale,
  ...botChecks,
});
export type ContactValues = z.input<typeof contactForm>;
export type ContactInput = z.output<typeof contactForm>;

export const messageStatus = z.object({ id: objectIdString, status: z.enum(["new", "read", "archived"]) });
