import { z } from "zod";

// Zod otherwise tries `eval` once to see if it may; the Content Security Policy refuses and reports it.
z.config({ jitless: true });
import { isLocalDate, isLocalTime } from "./dates";
import { parseRupees } from "./money";

/**
 * Shared Zod building blocks. The same schema validates in the browser (React Hook Form) and on
 * the server (TECH-08). Messages are translation keys from messages/<locale>/validation.json.
 * Covers §19.4: empty form, invalid phone, invalid date, negative and zero quantity.
 */

/** Indian mobile number → E.164 "+91XXXXXXXXXX". Accepts spaces, dashes, a leading 0, 91 or +91. */
export function normaliseIndianMobile(input: string): string | null {
  const digits = input.replace(/[\s\-().]/g, "");
  const m = /^(?:\+?91|0)?([6-9]\d{9})$/.exec(digits);
  return m ? `+91${m[1]}` : null;
}

export const requiredText = (max = 200) =>
  z
    .string({ error: "validation.required" })
    .trim()
    .min(1, "validation.required")
    .max(max, "validation.tooLong");

/** Optional text; an empty or blank value becomes undefined. */
export const optionalText = (max = 2000) =>
  z
    .string()
    .trim()
    .max(max, "validation.tooLong")
    .transform((value) => (value === "" ? undefined : value))
    .optional();

export const phoneIN = z
  .string({ error: "validation.required" })
  .trim()
  .min(1, "validation.required")
  .transform((value, ctx) => {
    const normalised = normaliseIndianMobile(value);
    if (!normalised) {
      ctx.addIssue({ code: "custom", message: "validation.phone" });
      return z.NEVER;
    }
    return normalised;
  });

export const email = z
  .string({ error: "validation.required" })
  .trim()
  .min(1, "validation.required")
  .max(254, "validation.tooLong")
  .pipe(z.email("validation.email"))
  .transform((value) => value.toLowerCase());

export const localDate = z
  .string({ error: "validation.required" })
  .min(1, "validation.required")
  .refine(isLocalDate, "validation.date");

export const localTime = z
  .string({ error: "validation.required" })
  .min(1, "validation.required")
  .refine(isLocalTime, "validation.time");

/** A count such as guests or quantity: a whole number of at least 1. */
export const positiveCount = (max = 100_000) =>
  z.coerce
    .number({ error: "validation.number" })
    .refine(Number.isFinite, "validation.number")
    .refine(Number.isInteger, "validation.wholeNumber")
    .refine((n) => n >= 0, "validation.negative")
    .refine((n) => n !== 0, "validation.zero")
    .refine((n) => n <= max, "validation.tooLarge");

/** Money typed in rupees ("1,14,000.50") → paise. */
export const rupeesInput = z
  .string({ error: "validation.required" })
  .trim()
  .min(1, "validation.required")
  .transform((value, ctx) => {
    const paise = parseRupees(value);
    if (paise === null) {
      ctx.addIssue({ code: "custom", message: "validation.money" });
      return z.NEVER;
    }
    return paise;
  });

/** 24-character hex ObjectId string, for ids that arrive from the browser. */
export const objectIdString = z.string().regex(/^[a-f0-9]{24}$/i, "validation.invalid");

/** Optimistic concurrency: every edit form sends back the version it loaded (IMP-15). */
export const version = z.number().int().nonnegative();

/** "+919830012345" → "98300 12345", the way people type it into the phone field. */
export const localPhone = (phone: string): string => phone.replace(/^\+91(\d{5})(\d{5})$/, "$1 $2");

/** An email that may be left empty; empty stays "". */
export const optionalEmail = z
  .string()
  .trim()
  .max(254, "validation.tooLong")
  .transform((value) => value.toLowerCase())
  .refine((value) => value === "" || z.email().safeParse(value).success, "validation.email");

/** Text that may be left empty; empty stays "". For form fields, which always hold a string. */
export const emptyableText = (max: number) => z.string().trim().max(max, "validation.tooLong");

/** The id of the record being edited, or "" for a new one. */
export const recordId = z.union([z.literal(""), objectIdString]);

/** A phone number that may be left empty; empty stays "". */
export const optionalPhoneIN = z
  .string()
  .trim()
  .transform((value, ctx) => {
    if (value === "") return "";
    const normalised = normaliseIndianMobile(value);
    if (normalised) return normalised;
    ctx.addIssue({ code: "custom", message: "validation.phone" });
    return z.NEVER;
  });

/** A web address that may be left empty. With `sites`, it must lead to one of them (or a subdomain). */
export const optionalLink = (sites?: readonly string[]) =>
  emptyableText(500).refine((value) => {
    if (value === "") return true;
    if (!URL.canParse(value)) return false;
    const { protocol, hostname, username } = new URL(value);
    if (protocol !== "https:" || username !== "" || !hostname.includes(".")) return false;
    return !sites || sites.some((site) => hostname === site || hostname.endsWith(`.${site}`));
  }, "validation.link");

/** A whole number typed into a text field. */
export const wholeNumber = (min: number, max: number) =>
  z
    .string()
    .trim()
    .min(1, "validation.required")
    .regex(/^\d+$/, "validation.wholeNumber")
    .transform(Number)
    .refine((n) => n >= min, "validation.zero")
    .refine((n) => n <= max, "validation.tooLarge");
