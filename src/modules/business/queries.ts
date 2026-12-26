import type { BrandLogo } from "@/components/brand/logo/brand-mark";
import type { LogoOption } from "@/components/brand/logo/marks";
import { DEFAULT_LOGO_OPTION } from "@/config/brand";
import { limits } from "@/config/limits";
import { notFound } from "@/core/errors";
import { localPhone } from "@/core/validation";
import { connectDb } from "@/lib/db/mongoose";
import type { BusinessContext } from "@/lib/db/scoped";
import { publicMediaUrl } from "@/modules/media/queries";
import { DEFAULT_BUSINESS } from "./constants";
import { Business, Settings } from "./model";
import { WEEK } from "./schema";

let cachedContext: BusinessContext | null = null;

/**
 * The business for this request. Today there is one, created by `pnpm seed`. When more businesses
 * are added later, this resolves the business from the host name instead (ARCHITECTURE §13).
 */
export async function getBusinessContext(): Promise<BusinessContext> {
  if (cachedContext) return cachedContext;
  await connectDb();
  const business = await Business.findOne({ slug: DEFAULT_BUSINESS.slug }, { _id: 1 }).lean();
  if (!business) {
    throw new Error("No business record found. Run `pnpm seed` once to create it (docs/SETUP.md).");
  }
  cachedContext = { businessId: business._id };
  return cachedContext;
}

/** Tests only. */
export function resetBusinessContextCache(): void {
  cachedContext = null;
}

/** Name and logo as the owner set them (LOGO-07). Safe for everyone. */
export interface Brand {
  name: { en: string; bn: string };
  logo: BrandLogo;
}

export async function getBrand(ctx: BusinessContext): Promise<Brand> {
  await connectDb();
  const row = await Business.findById(ctx.businessId, { name: 1, logo: 1 }).lean();
  if (!row?.name) throw notFound();
  const imageId = row.logo?.mediaAssetId;
  return {
    name: { en: row.name.en, bn: row.name.bn ?? "" },
    logo: { option: (row.logo?.option ?? DEFAULT_LOGO_OPTION) as LogoOption, // the schema allows only 1, 2 and 3
      imageUrl: imageId ? await publicMediaUrl(ctx, imageId) : null },
  };
}

export const brandName = (brand: Brand, locale: "en" | "bn"): string =>
  locale === "bn" && brand.name.bn ? brand.name.bn : brand.name.en;

/** For pages anyone can open: null when the database cannot be reached, so the page still works. */
export async function getSiteBrand(): Promise<Brand | null> {
  try {
    return await getBrand(await getBusinessContext());
  } catch (error) {
    console.error("The business name and logo could not be read; the built-in ones are shown.", error);
    return null;
  }
}

/** The Business Profile form's values; empty fields are "". Owner only (UPI and version). */
export interface BusinessProfile {
  nameEn: string;
  nameBn: string;
  phone: string;
  whatsapp: string;
  email: string;
  addressEn: string;
  addressBn: string;
  mapUrl: string;
  hours: { day: number; open: string; close: string; closed: boolean }[];
  social: { facebook: string; instagram: string; youtube: string; x: string; linkedin: string };
  upiId: string;
  upiName: string;
  version: number;
}

export async function getBusinessProfile(ctx: BusinessContext): Promise<BusinessProfile> {
  await connectDb();
  const row = await Business.findById(ctx.businessId).lean();
  if (!row?.name) throw notFound();
  return {
    nameEn: row.name.en,
    nameBn: row.name.bn ?? "",
    phone: localPhone(row.phone ?? ""),
    whatsapp: localPhone(row.whatsapp ?? ""),
    email: row.email ?? "",
    addressEn: row.address?.en ?? "",
    addressBn: row.address?.bn ?? "",
    mapUrl: row.mapUrl ?? "",
    hours: WEEK.map((day) => {
      const saved = row.hours.find((h) => h.day === day);
      return { day, open: saved?.open ?? "", close: saved?.close ?? "", closed: saved?.closed ?? false };
    }),
    social: {
      facebook: row.social?.facebook ?? "",
      instagram: row.social?.instagram ?? "",
      youtube: row.social?.youtube ?? "",
      x: row.social?.x ?? "",
      linkedin: row.social?.linkedin ?? "",
    },
    upiId: row.upiId ?? "",
    upiName: row.upiName ?? "",
    version: row.version,
  };
}

/** Where customers pay (PAY-03). It is meant to be shown to a customer who has something to pay; null until the owner sets it. */
export async function getUpi(ctx: BusinessContext): Promise<{ id: string; name: string } | null> {
  await connectDb();
  const row = await Business.findById(ctx.businessId, { upiId: 1, upiName: 1, name: 1 }).lean();
  return row?.upiId ? { id: row.upiId, name: row.upiName || (row.name?.en ?? "") } : null;
}

/** The rules that quotations and bookings follow. Server only; customers see their effect, not the numbers. */
export interface BookingRules {
  quotationValidityDays: number;
  defaultAdvancePercentBp: number;
  balanceDueDays: number;
  minNoticeDays: number;
  /** null = no limit */
  maxEventsPerDay: number | null;
  quotationTerms: { en: string; bn: string };
  /** what a late cancellation usually costs: the share of the agreed price from that many days before the event */
  cancellationTiers: { daysBefore: number; percentBp: number }[];
  vendorPhoneShareDefault: boolean;
}

export async function getBookingRules(ctx: BusinessContext): Promise<BookingRules> {
  await connectDb();
  const row = await Settings.findOne({ businessId: ctx.businessId }).lean();
  if (!row) throw notFound();
  return {
    quotationValidityDays: row.quotationValidityDays,
    defaultAdvancePercentBp: row.defaultAdvancePercentBp,
    balanceDueDays: row.balanceDueDays ?? 0,
    minNoticeDays: row.minNoticeDays,
    maxEventsPerDay: row.maxEventsPerDay ?? null,
    quotationTerms: { en: row.quotationTerms?.en ?? "", bn: row.quotationTerms?.bn ?? "" },
    cancellationTiers: (row.cancellationPolicy?.tiers ?? []).map((t) => ({ daysBefore: t.daysBefore, percentBp: t.percentBp })),
    vendorPhoneShareDefault: row.vendorPhoneShareDefault,
  };
}

/** As typed in the form, so numbers are text. */
export interface BookingSettings {
  quotationValidityDays: string;
  defaultAdvancePercent: string;
  balanceDueDays: string;
  minNoticeDays: string;
  maxEventsPerDay: string;
  termsEn: string;
  termsBn: string;
  cancellationTiers: { daysBefore: string; percent: string }[];
  vendorPhoneShareDefault: boolean;
  tastingCharge: number | null;
  tastingDeducted: boolean;
  ideasPerCustomer: string;
  ideasPerDay: string;
  version: number;
}

export async function getBookingSettings(ctx: BusinessContext): Promise<BookingSettings> {
  await connectDb();
  const row = await Settings.findOne({ businessId: ctx.businessId }).lean();
  if (!row) throw notFound();
  return {
    quotationValidityDays: String(row.quotationValidityDays),
    defaultAdvancePercent: String(row.defaultAdvancePercentBp / 100),
    balanceDueDays: String(row.balanceDueDays ?? 0),
    minNoticeDays: String(row.minNoticeDays),
    maxEventsPerDay: row.maxEventsPerDay == null ? "" : String(row.maxEventsPerDay),
    termsEn: row.quotationTerms?.en ?? "",
    termsBn: row.quotationTerms?.bn ?? "",
    cancellationTiers: (row.cancellationPolicy?.tiers ?? []).map((t) => ({ daysBefore: String(t.daysBefore), percent: String(t.percentBp / 100) })),
    vendorPhoneShareDefault: row.vendorPhoneShareDefault,
    tastingCharge: row.tasting?.defaultChargePaise ?? null,
    tastingDeducted: row.tasting?.deductFromFinalBill ?? false,
    ideasPerCustomer: String(row.ai?.perCustomerPerDay ?? limits.ai.perCustomerPerDay),
    ideasPerDay: String(row.ai?.globalPerDay ?? limits.ai.globalPerDay),
    version: row.version,
  };
}

/** How many ideas the design studio may ask an outside service for (AI-07); the owner's numbers. */
export interface AssistLimits {
  perCustomer: number;
  perDay: number;
}
export async function getAssistLimits(ctx: BusinessContext): Promise<AssistLimits> {
  await connectDb();
  const row = await Settings.findOne({ businessId: ctx.businessId }, { ai: 1 }).lean();
  return { perCustomer: row?.ai?.perCustomerPerDay ?? limits.ai.perCustomerPerDay, perDay: row?.ai?.globalPerDay ?? limits.ai.globalPerDay };
}
