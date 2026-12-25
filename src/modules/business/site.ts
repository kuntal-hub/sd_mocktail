import { Types } from "mongoose";
import { connection } from "next/server";
import type { BrandLogo } from "@/components/brand/logo/brand-mark";
import { connectDb } from "@/lib/db/mongoose";
import { publicCache } from "@/lib/db/public-cache";
import type { BusinessContext } from "@/lib/db/scoped";
import { localPhone } from "@/core/validation";
import { Business } from "./model";
import { getBrand, getBusinessContext } from "./queries";

/*
 * What the public website knows about the business. Public pages are prepared in advance when a
 * database answers during the build, and are refreshed when the owner changes something. A build
 * without a database (the Docker image) still succeeds: the pages are then made on the first visit.
 */

async function findBusinessId(): Promise<string | null> {
  "use cache";
  publicCache("business");
  try {
    return (await getBusinessContext()).businessId.toHexString();
  } catch (error) {
    if (process.env.NEXT_PHASE === "phase-production-build") return null;
    throw error;
  }
}

/** The first line of every public page and layout. */
export async function siteContext(): Promise<BusinessContext> {
  const id = await findBusinessId();
  if (id) return { businessId: new Types.ObjectId(id) };
  await connection();
  return getBusinessContext();
}

export interface OpeningHours {
  /** 0 is Sunday */
  day: number;
  open: string;
  close: string;
  closed: boolean;
}

/** Contact details as visitors see them. Empty text when the owner has not filled a field in. */
export interface SiteProfile {
  name: { en: string; bn: string };
  logo: BrandLogo;
  phone: string;
  whatsapp: string;
  email: string;
  address: { en: string; bn: string };
  mapUrl: string;
  geo: { lat: number; lng: number } | null;
  hours: OpeningHours[];
  social: { site: "facebook" | "instagram" | "youtube" | "x" | "linkedin"; url: string }[];
}

export async function getSiteProfile(ctx: BusinessContext): Promise<SiteProfile> {
  return cachedProfile(ctx.businessId.toHexString());
}

async function cachedProfile(businessId: string): Promise<SiteProfile> {
  "use cache";
  publicCache("business");
  await connectDb();
  const ctx = { businessId: new Types.ObjectId(businessId) };
  const [brand, row] = await Promise.all([
    getBrand(ctx),
    Business.findById(businessId, { phone: 1, whatsapp: 1, email: 1, address: 1, mapUrl: 1, geo: 1, hours: 1, social: 1 }).lean(),
  ]);
  const social = row?.social;
  return {
    name: { en: brand.name.en, bn: brand.name.bn || brand.name.en },
    logo: brand.logo,
    phone: row?.phone ?? "",
    whatsapp: row?.whatsapp ?? "",
    email: row?.email ?? "",
    address: { en: row?.address?.en ?? "", bn: row?.address?.bn || (row?.address?.en ?? "") },
    mapUrl: row?.mapUrl ?? "",
    geo: row?.geo?.lat != null && row.geo.lng != null ? { lat: row.geo.lat, lng: row.geo.lng } : null,
    hours: (row?.hours ?? [])
      .filter((h) => h.closed || (h.open && h.close))
      .map((h) => ({ day: h.day, open: h.open ?? "", close: h.close ?? "", closed: h.closed })),
    social: (["facebook", "instagram", "youtube", "x", "linkedin"] as const).flatMap((site) => (social?.[site] ? [{ site, url: social[site] }] : [])),
  };
}

export const telLink = (phone: string) => `tel:${phone}`;
/** "+91 98765 43210" */
export const phoneText = (phone: string) => `+91 ${localPhone(phone)}`;
export const whatsappLink = (phone: string, text: string) => `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
