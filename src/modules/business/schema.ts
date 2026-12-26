import { z } from "zod";
import { isLocalTime } from "@/core/dates";
import {
  emptyableText,
  objectIdString,
  optionalEmail,
  optionalLink,
  optionalPhoneIN,
  requiredText,
  version,
  wholeNumber,
} from "@/core/validation";

/** 0 is Sunday, as in the database; the week is shown from Monday. */
export const WEEK = [1, 2, 3, 4, 5, 6, 0] as const;

const time = z.string().refine((v) => v === "" || isLocalTime(v), "validation.time");

/** A day with neither times nor "closed" is simply not stated anywhere; nothing is assumed. */
const dayHours = z
  .object({ day: z.number().int().min(0).max(6), open: time, close: time, closed: z.boolean() })
  .superRefine((d, ctx) => {
    if (d.closed || (d.open === "") === (d.close === "")) return;
    ctx.addIssue({ code: "custom", path: [d.open === "" ? "open" : "close"], message: "validation.required" });
  });

/** Each social link must lead to that site, so an icon never opens something else. */
export const SOCIAL_SITES = {
  facebook: ["facebook.com", "fb.com"],
  instagram: ["instagram.com"],
  youtube: ["youtube.com", "youtu.be"],
  x: ["x.com", "twitter.com"],
  linkedin: ["linkedin.com"],
} as const;
export type SocialSite = keyof typeof SOCIAL_SITES;
export const SOCIAL_KEYS = Object.keys(SOCIAL_SITES) as SocialSite[];

/** Business Profile (ADM-02.s, PUB-17, PAY-03). Everything but the name may stay empty. */
export const businessProfile = z
  .object({
    nameEn: requiredText(100),
    nameBn: emptyableText(100),
    phone: optionalPhoneIN,
    whatsapp: optionalPhoneIN,
    email: optionalEmail,
    addressEn: emptyableText(500),
    addressBn: emptyableText(500),
    mapUrl: optionalLink(),
    hours: z.array(dayHours).length(7),
    social: z.object({
      facebook: optionalLink(SOCIAL_SITES.facebook),
      instagram: optionalLink(SOCIAL_SITES.instagram),
      youtube: optionalLink(SOCIAL_SITES.youtube),
      x: optionalLink(SOCIAL_SITES.x),
      linkedin: optionalLink(SOCIAL_SITES.linkedin),
    }),
    upiId: z
      .string()
      .trim()
      .refine((v) => v === "" || /^[a-z0-9._-]{2,256}@[a-z][a-z0-9]{1,63}$/i.test(v), "validation.upi"),
    upiName: emptyableText(100),
    version,
  })
  .superRefine((p, ctx) => {
    // The payer's app shows this name; without it nobody can check whom they are paying.
    if (p.upiId && !p.upiName) ctx.addIssue({ code: "custom", path: ["upiName"], message: "validation.required" });
  });
export type BusinessProfileInput = z.output<typeof businessProfile>;

export const logoOption = z.union([z.literal(1), z.literal(2), z.literal(3)]);
export const logoUpload = objectIdString;

/** Booking settings (ADM-03). Later phases add their own groups. */
export const bookingSettings = z.object({
  quotationValidityDays: wholeNumber(1, 365),
  defaultAdvancePercent: wholeNumber(0, 100),
  balanceDueDays: wholeNumber(0, 365),
  minNoticeDays: wholeNumber(0, 365),
  /** empty means no limit */
  maxEventsPerDay: z.union([z.literal("").transform(() => null), wholeNumber(1, 100)]),
  /** printed under every new quotation */
  termsEn: emptyableText(4000),
  termsBn: emptyableText(4000),
  /** what a cancellation usually costs (D-038): only a proposal, the owner decides each time */
  cancellationTiers: z
    .array(z.object({ daysBefore: wholeNumber(0, 730), percent: wholeNumber(0, 100) }))
    .max(10, "validation.tooLarge")
    .superRefine((tiers, ctx) => {
      tiers.forEach((t, i) => {
        if (tiers.findIndex((x) => x.daysBefore === t.daysBefore) !== i) ctx.addIssue({ code: "custom", path: [i, "daysBefore"], message: "settings.errors.sameDays" });
      });
    }),
  vendorPhoneShareDefault: z.boolean(),
  /** what a food tasting usually costs; empty = decided each time, 0 = nothing */
  tastingCharge: z.number({ error: "validation.money" }).int().min(0, "validation.money").nullable(),
  /** it counts towards the final bill (D-037) */
  tastingDeducted: z.boolean(),
  /** questions to the outside service of the design studio (AI-07); 0 switches it off */
  ideasPerCustomer: wholeNumber(0, 100),
  ideasPerDay: wholeNumber(0, 10_000),
  version,
});
export type BookingSettingsInput = z.output<typeof bookingSettings>;
