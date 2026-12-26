import type { Types } from "mongoose";
import type { LogoOption } from "@/components/brand/logo/marks";
import { conflict, notFound } from "@/core/errors";
import type { BusinessContext } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { cleanText } from "@/lib/sanitize";
import { finishUpload, type MediaOwner, removeAsset } from "@/modules/media/service";
import { recordAudit } from "@/modules/system/service";
import { DEFAULT_BUSINESS } from "./constants";
import { Business, Settings } from "./model";
import type { BookingSettingsInput, BusinessProfileInput } from "./schema";

/**
 * The single business (FUT-01). The seed creates it with its settings in one transaction.
 * The record is real starting data, not demo data (D-024), so the seed may run in production.
 */
export interface EnsureBusinessResult {
  businessId: Types.ObjectId;
  created: boolean;
}

/** Creates the business and its settings if they do not exist yet. Safe to run more than once. */
export async function ensureBusiness(): Promise<EnsureBusinessResult> {
  return withTransaction(async () => {
    const existing = await Business.findOne({ slug: DEFAULT_BUSINESS.slug }).lean();
    if (existing) {
      const hasSettings = await Settings.exists({ businessId: existing._id });
      if (!hasSettings) await Settings.create([{ businessId: existing._id }]);
      return { businessId: existing._id, created: false };
    }
    const [business] = await Business.create([
      { slug: DEFAULT_BUSINESS.slug, name: { ...DEFAULT_BUSINESS.name } },
    ]);
    if (!business) throw new Error("business was not created");
    await Settings.create([{ businessId: business._id }]);
    return { businessId: business._id, created: true };
  });
}

type OwnerContext = BusinessContext & { userId: Types.ObjectId };

const auditSettings = (
  owner: OwnerContext,
  action: string,
  before: Record<string, unknown>,
  after: Record<string, unknown>,
) =>
  recordAudit(owner, {
    actorUserId: owner.userId,
    actorRole: "owner",
    category: "settings",
    action,
    entity: "business",
    entityId: owner.businessId.toHexString(),
    before,
    after,
  });

/** Business Profile (ADM-02.s). Every change is in the audit log: these are the business's own details. */
export async function saveBusinessProfile(owner: OwnerContext, input: BusinessProfileInput): Promise<void> {
  const text = (value: string, multiline = false) => cleanText(value, { multiline, maxLength: 500 });
  const after = {
    name: { en: text(input.nameEn), bn: text(input.nameBn) },
    phone: input.phone || null,
    whatsapp: input.whatsapp || null,
    email: input.email || null,
    address: { en: text(input.addressEn, true), bn: text(input.addressBn, true) },
    mapUrl: input.mapUrl || null,
    // A day with no times that is not "closed" is not stated, so it is not kept.
    hours: input.hours
      .filter((h) => h.closed || h.open)
      .map((h) => ({ day: h.day, open: h.closed ? null : h.open, close: h.closed ? null : h.close, closed: h.closed })),
    social: {
      facebook: input.social.facebook || null,
      instagram: input.social.instagram || null,
      youtube: input.social.youtube || null,
      x: input.social.x || null,
      linkedin: input.social.linkedin || null,
    },
    upiId: input.upiId || null,
    upiName: text(input.upiName) || null,
  };
  await withTransaction(async () => {
    const row = await Business.findOneAndUpdate(
      { _id: owner.businessId, version: input.version },
      { $set: after, $inc: { version: 1 } },
      { returnDocument: "before", runValidators: true },
    ).lean();
    if (!row) throw conflict();
    const before = Object.fromEntries(Object.keys(after).map((key) => [key, row[key as keyof typeof after] ?? null]));
    await auditSettings(owner, "business.profile_changed", before, after);
  });
}

/**
 * Sets the logo and removes the picture it replaces. The profile's version stays as it is: its form
 * does not hold the logo, so changing one never blocks saving the other.
 */
async function setLogo(owner: OwnerContext, set: { option?: LogoOption; mediaAssetId: Types.ObjectId | null }): Promise<void> {
  const old = await withTransaction(async () => {
    const row = await Business.findOneAndUpdate(
      { _id: owner.businessId },
      { $set: { "logo.mediaAssetId": set.mediaAssetId, ...(set.option ? { "logo.option": set.option } : {}) } },
      { returnDocument: "before", runValidators: true },
    ).lean();
    if (!row) throw notFound();
    const before = { option: row.logo?.option, mediaAssetId: row.logo?.mediaAssetId ?? null };
    await auditSettings(owner, "business.logo_changed", { logo: before }, { logo: { ...before, ...set } });
    return before.mediaAssetId;
  });
  if (old && !old.equals(set.mediaAssetId ?? undefined)) await removeAsset(mediaOwner(owner), old);
}

const mediaOwner = (owner: OwnerContext): MediaOwner => ({
  businessId: owner.businessId,
  userId: owner.userId,
  ownerKind: "business",
  ownerId: owner.businessId,
});

/** One of the three drawn logos (LOGO-06). */
export const chooseLogo = (owner: OwnerContext, option: LogoOption): Promise<void> =>
  setLogo(owner, { option, mediaAssetId: null });

/** The owner's own picture (LOGO-07), after the server has checked the stored file. */
export async function replaceLogo(owner: OwnerContext, assetId: Types.ObjectId): Promise<void> {
  const asset = await finishUpload(mediaOwner(owner), assetId, "logo");
  await setLogo(owner, { mediaAssetId: asset._id });
}

/** The booking settings as the log shows them: short values that a person can compare. */
const readable = (s: {
  quotationValidityDays: number;
  defaultAdvancePercentBp: number;
  balanceDueDays?: number | null;
  minNoticeDays: number;
  maxEventsPerDay?: number | null;
  quotationTerms?: { en?: string | null; bn?: string | null } | null;
  cancellationPolicy?: { tiers: readonly { daysBefore: number; percentBp: number }[] } | null;
  vendorPhoneShareDefault: boolean;
  ai?: { perCustomerPerDay?: number | null; globalPerDay?: number | null } | null;
  tasting?: { defaultChargePaise?: number | null; deductFromFinalBill?: boolean | null } | null;
}) => ({
  quotationValidityDays: s.quotationValidityDays,
  defaultAdvancePercentBp: s.defaultAdvancePercentBp,
  balanceDueDays: s.balanceDueDays ?? 0,
  minNoticeDays: s.minNoticeDays,
  maxEventsPerDay: s.maxEventsPerDay ?? null,
  termsEn: s.quotationTerms?.en ?? "",
  termsBn: s.quotationTerms?.bn ?? "",
  cancellationRules: (s.cancellationPolicy?.tiers ?? []).map((t) => `${t.daysBefore} days: ${t.percentBp / 100}%`).join(", "),
  vendorPhoneShareDefault: s.vendorPhoneShareDefault,
  tastingChargePaise: s.tasting?.defaultChargePaise ?? null, // null: decided each time
  tastingDeducted: s.tasting?.deductFromFinalBill ?? false,
  ideasPerCustomer: s.ai?.perCustomerPerDay ?? null,
  ideasPerDay: s.ai?.globalPerDay ?? null,
});

export async function saveBookingSettings(owner: OwnerContext, input: BookingSettingsInput): Promise<void> {
  const after = {
    quotationValidityDays: input.quotationValidityDays,
    defaultAdvancePercentBp: input.defaultAdvancePercent * 100,
    balanceDueDays: input.balanceDueDays,
    minNoticeDays: input.minNoticeDays,
    maxEventsPerDay: input.maxEventsPerDay,
    quotationTerms: { en: cleanText(input.termsEn, { multiline: true, maxLength: 4000 }), bn: cleanText(input.termsBn, { multiline: true, maxLength: 4000 }) },
    "cancellationPolicy.tiers": input.cancellationTiers
      .map((t) => ({ daysBefore: t.daysBefore, percentBp: t.percent * 100 }))
      .sort((a, b) => b.daysBefore - a.daysBefore),
    vendorPhoneShareDefault: input.vendorPhoneShareDefault,
    tasting: { defaultChargePaise: input.tastingCharge, deductFromFinalBill: input.tastingDeducted },
    ai: { perCustomerPerDay: input.ideasPerCustomer, globalPerDay: input.ideasPerDay },
  };
  await withTransaction(async () => {
    const row = await Settings.findOneAndUpdate(
      { businessId: owner.businessId, version: input.version },
      { $set: after, $inc: { version: 1 } },
      { returnDocument: "before", runValidators: true },
    ).lean();
    if (!row) throw conflict();
    await auditSettings(owner, "settings.bookings_changed", readable(row), readable({ ...after, cancellationPolicy: { tiers: after["cancellationPolicy.tiers"] } }));
  });
}
