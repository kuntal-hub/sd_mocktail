import type { Types } from "mongoose";
import { limits } from "@/config/limits";
import type { LocalDate } from "@/core/dates";
import { notFound } from "@/core/errors";
import type { DocumentKind } from "@/core/media";
import { SERVICE_KEYS, type ServiceKey, type VendorStatus } from "@/core/service-types";
import {
  type DayClash,
  dayClash,
  LIVE_RATE_STATUSES,
  type LiveRateStatus,
  type MarkedDay,
  markedDay,
  type PhotoStatus,
  type RateUnit,
} from "@/core/vendor-work";
import { objectIdString } from "@/core/validation";
import { connectDb } from "@/lib/db/mongoose";
import { personSearch } from "@/lib/db/person-search";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { type Text2, text2 } from "@/modules/catalog/dto";
import { mediaNames } from "@/modules/media/queries";
import { ServiceZone } from "@/modules/pricing/model";
import { Vendor, VendorAvailability, type VendorDoc, VendorPortfolioItem, VendorRateCard } from "./model";
import type { PublicProfileValues } from "./schema";

export interface VendorAccess {
  id: Types.ObjectId;
  status: VendorStatus;
  statusReason: string | null;
}

export async function findVendorAccessByUser(
  ctx: BusinessContext,
  userId: Types.ObjectId,
): Promise<VendorAccess | null> {
  await connectDb();
  const row = await scoped(Vendor, ctx).findOne({ userId });
  return row ? { id: row._id, status: row.status, statusReason: row.statusReason ?? null } : null;
}

export async function countVendors(ctx: BusinessContext, status: VendorStatus): Promise<number> {
  await connectDb();
  return scoped(Vendor, ctx).countDocuments({ status });
}

/** What a vendor sees about themselves. Never the owner's notes. */
export interface VendorProfile {
  businessName: string;
  contactPerson: string;
  email: string;
  phone: string;
  serviceKeys: ServiceKey[];
  areaNotes: string;
  zoneIds: string[];
  version: number;
}

export async function getVendorProfile(ctx: BusinessContext, vendorId: Types.ObjectId): Promise<VendorProfile> {
  await connectDb();
  const row = await scoped(Vendor, ctx).findById(vendorId);
  if (!row) throw notFound();
  return toProfile(row);
}

function toProfile(row: VendorDoc): VendorProfile {
  return {
    businessName: row.businessName,
    contactPerson: row.contactPerson,
    email: row.email ?? "",
    phone: row.phone,
    serviceKeys: row.serviceKeys,
    areaNotes: row.areaNotes,
    zoneIds: row.zoneIds.map((id) => id.toHexString()),
    version: row.version,
  };
}

/** The zones a vendor can tick, by name only: what a zone costs the customer is not theirs to see. */
export async function listAreaZones(ctx: BusinessContext): Promise<{ id: string; name: Text2 }[]> {
  await connectDb();
  const rows = await scoped(ServiceZone, ctx).find({ active: true }).sort({ order: 1, _id: 1 });
  return rows.map((z) => ({ id: z._id.toHexString(), name: text2(z.name) }));
}

export interface VendorDocument {
  /** The file's id, for /api/files/[assetId]. */
  id: string;
  kind: DocumentKind;
  /** null when the stored file is gone. */
  name: string | null;
  uploadedAt: string;
}

export async function listVendorDocuments(ctx: BusinessContext, vendorId: Types.ObjectId): Promise<VendorDocument[]> {
  await connectDb();
  const row = await scoped(Vendor, ctx).findById(vendorId);
  if (!row) throw notFound();
  return withNames(ctx, row.documents);
}

async function withNames(ctx: BusinessContext, documents: VendorDoc["documents"]): Promise<VendorDocument[]> {
  const files = await mediaNames(ctx, documents.map((d) => d.mediaAssetId));
  return documents
    .map((d) => ({
      id: d.mediaAssetId.toHexString(),
      kind: d.kind,
      name: files.get(d.mediaAssetId.toHexString())?.name ?? null,
      uploadedAt: d.uploadedAt.toISOString(),
    }))
    .reverse();
}

export interface VendorListItem {
  id: string;
  businessName: string;
  contactPerson: string;
  phone: string;
  serviceKeys: ServiceKey[];
  status: VendorStatus;
}

export async function listVendors(
  ctx: BusinessContext,
  { q, status, page }: { q: string; status: VendorStatus | null; page: number },
): Promise<{ items: VendorListItem[]; totalPages: number }> {
  await connectDb();
  const size = limits.pagination.defaultPageSize;
  const where = { ...(status ? { status } : {}), ...personSearch(q, "businessNameLower") };
  const vendors = scoped(Vendor, ctx);
  const [rows, total] = await Promise.all([
    vendors.find(where).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * size).limit(size),
    vendors.countDocuments(where),
  ]);
  return {
    items: rows.map((r) => ({
      id: r._id.toHexString(),
      businessName: r.businessName,
      contactPerson: r.contactPerson,
      phone: r.phone,
      serviceKeys: r.serviceKeys,
      status: r.status,
    })),
    totalPages: Math.max(1, Math.ceil(total / size)),
  };
}

/** Everything the owner sees about one vendor. Never send this to anyone else. */
export interface VendorRecord extends VendorProfile {
  id: string;
  ownerNotes: string;
  status: VendorStatus;
  statusReason: string | null;
  registered: boolean;
  createdAt: Date;
  documents: VendorDocument[];
  /** what the website says about them */
  website: PublicProfileValues & { featured: boolean };
}

export async function getVendorRecord(ctx: BusinessContext, id: string): Promise<VendorRecord | null> {
  if (!objectIdString.safeParse(id).success) return null;
  await connectDb();
  const row = await scoped(Vendor, ctx).findById(id);
  if (!row) return null;
  return {
    ...toProfile(row),
    id: row._id.toHexString(),
    ownerNotes: row.ownerNotes ?? "",
    status: row.status,
    statusReason: row.statusReason ?? null,
    registered: Boolean(row.userId),
    createdAt: row.createdAt,
    documents: await withNames(ctx, row.documents),
    website: {
      id: row._id.toHexString(),
      published: row.publicProfile?.published ?? false,
      featured: row.publicProfile?.featured ?? false,
      name: row.publicProfile?.displayName ?? row.businessName,
      summaryEn: row.publicProfile?.summary?.en ?? "",
      summaryBn: row.publicProfile?.summary?.bn ?? "",
      prices: SERVICE_KEYS.filter((k) => row.serviceKeys.includes(k)).map((serviceKey) => ({
        serviceKey,
        paise: row.publicProfile?.fromPrices.find((p) => p.serviceKey === serviceKey)?.paise ?? null,
      })),
      version: row.version,
    },
  };
}

export interface WebsiteVendor {
  id: string;
  name: string;
  serviceKeys: ServiceKey[];
  featured: boolean;
}

/** The vendors visitors can see, the ones put forward first and in their order (CMP-05). Owner only. */
export async function listWebsiteVendors(ctx: BusinessContext): Promise<WebsiteVendor[]> {
  await connectDb();
  const rows = await scoped(Vendor, ctx)
    .find({ status: "approved", "publicProfile.published": true })
    .sort({ "publicProfile.featured": -1, "publicProfile.featuredOrder": 1, businessNameLower: 1 });
  return rows.map((r) => ({
    id: r._id.toHexString(),
    name: r.publicProfile?.displayName || r.businessName,
    serviceKeys: r.serviceKeys,
    featured: r.publicProfile?.featured ?? false,
  }));
}

// ---------------------------------------------------------------------------------------------
// Services, rates, photos and days (VEN-04 to VEN-06). For the vendor and the owner only: a customer
// never sees a vendor's rate, and nothing that calculates a customer price reads these.
// ---------------------------------------------------------------------------------------------

export interface VendorRate {
  id: string;
  serviceKey: ServiceKey;
  title: string;
  unit: RateUnit;
  ratePaise: number;
  notes: string;
  status: LiveRateStatus;
  reason: string | null;
  sentAt: string;
  /** For a change that waits: what it would replace. */
  replaces: { title: string; unit: RateUnit; ratePaise: number } | null;
  /** For an approved rate: a change of it is waiting. */
  changeWaiting: boolean;
}

export async function listVendorRates(ctx: BusinessContext, vendorId: Types.ObjectId): Promise<VendorRate[]> {
  await connectDb();
  const rows = await scoped(VendorRateCard, ctx)
    .find({ vendorId, status: { $in: LIVE_RATE_STATUSES } })
    .sort({ createdAt: 1, _id: 1 });
  const byId = new Map(rows.map((r) => [r._id.toHexString(), r]));
  const changing = new Set(rows.filter((r) => r.status === "pending").map((r) => r.supersedesId?.toHexString()));
  return rows
    .map((r) => {
      const id = r._id.toHexString();
      const old = r.supersedesId ? byId.get(r.supersedesId.toHexString()) : undefined;
      return {
        id,
        serviceKey: r.serviceKey,
        title: r.title,
        unit: r.unit,
        ratePaise: r.ratePaise!,
        notes: r.notes,
        status: r.status as LiveRateStatus,
        reason: r.reason ?? null,
        sentAt: r.createdAt.toISOString(),
        replaces: old ? { title: old.title, unit: old.unit, ratePaise: old.ratePaise! } : null,
        changeWaiting: changing.has(id),
      };
    })
    .sort(
      (a, b) =>
        SERVICE_KEYS.indexOf(a.serviceKey) - SERVICE_KEYS.indexOf(b.serviceKey) || a.sentAt.localeCompare(b.sentAt),
    );
}

export interface ServiceRequest {
  serviceKeys: ServiceKey[];
  status: "pending" | "rejected";
  requestedAt: string;
  reason: string | null;
}

export async function getServiceRequest(ctx: BusinessContext, vendorId: Types.ObjectId): Promise<ServiceRequest | null> {
  await connectDb();
  const row = await scoped(Vendor, ctx).findById(vendorId);
  if (!row) throw notFound();
  const request = row.serviceRequest;
  if (!request) return null;
  return {
    serviceKeys: request.serviceKeys,
    status: request.status,
    requestedAt: request.requestedAt.toISOString(),
    reason: request.reason ?? null,
  };
}

export interface PortfolioPhoto {
  id: string;
  /** Opens for the vendor and the owner, and for everyone once approved. */
  url: string;
  serviceKey: ServiceKey;
  captionEn: string;
  captionBn: string;
  status: PhotoStatus;
  reason: string | null;
  sentAt: string;
}

const photoUrl = (assetId: Types.ObjectId) => `/api/photos/${assetId.toHexString()}`;

export async function listPortfolio(ctx: BusinessContext, vendorId: Types.ObjectId): Promise<PortfolioPhoto[]> {
  await connectDb();
  const rows = await scoped(VendorPortfolioItem, ctx).find({ vendorId }).sort({ createdAt: -1, _id: -1 });
  return rows.map((r) => ({
    id: r._id.toHexString(),
    url: photoUrl(r.mediaAssetId),
    serviceKey: r.serviceKey,
    captionEn: r.caption?.en ?? "",
    captionBn: r.caption?.bn ?? "",
    status: r.status,
    reason: r.reason ?? null,
    sentAt: r.createdAt.toISOString(),
  }));
}

/** Whether anyone may see this photo: approved by the owner, of a vendor who is still approved (VEN-06). */
export async function isPublicPortfolioPhoto(ctx: BusinessContext, assetId: Types.ObjectId): Promise<boolean> {
  await connectDb();
  const item = await scoped(VendorPortfolioItem, ctx).findOne({ mediaAssetId: assetId, status: "approved" });
  if (!item) return false;
  return Boolean(await scoped(Vendor, ctx).exists({ _id: item.vendorId, status: "approved" }));
}

export async function listMarkedDays(
  ctx: BusinessContext,
  vendorId: Types.ObjectId,
  from: LocalDate,
  to: LocalDate,
): Promise<MarkedDay[]> {
  await connectDb();
  const rows = await scoped(VendorAvailability, ctx).find({ vendorId, date: { $gte: from, $lte: to } }).sort({ date: 1 });
  return rows.flatMap((row) => markedDay(row) ?? []);
}

/** For choosing a vendor: the days on which this work would clash. `except` is the assignment itself. */
export async function findDayClashes(
  ctx: BusinessContext,
  vendorId: Types.ObjectId,
  dates: readonly LocalDate[],
  except?: Types.ObjectId,
): Promise<DayClash[]> {
  await connectDb();
  const rows = await scoped(VendorAvailability, ctx).find({ vendorId, date: { $in: [...dates] } }).sort({ date: 1 });
  return rows.flatMap(
    (row) => dayClash({ ...row, assignmentIds: row.assignmentIds.filter((id) => !except?.equals(id)) }) ?? [],
  );
}

/** Real numbers for the vendor's home page. */
export async function getVendorFigures(ctx: BusinessContext, vendorId: Types.ObjectId) {
  await connectDb();
  const rates = scoped(VendorRateCard, ctx);
  const photos = scoped(VendorPortfolioItem, ctx);
  const count = async (kind: typeof rates | typeof photos, status: "pending" | "approved" | "rejected") =>
    kind.countDocuments({ vendorId, status });
  const [vendor, ratesApproved, ratesWaiting, ratesRejected, photosApproved, photosWaiting, photosRejected] =
    await Promise.all([
      scoped(Vendor, ctx).findById(vendorId),
      count(rates, "approved"),
      count(rates, "pending"),
      count(rates, "rejected"),
      count(photos, "approved"),
      count(photos, "pending"),
      count(photos, "rejected"),
    ]);
  if (!vendor) throw notFound();
  return {
    rates: { approved: ratesApproved, waiting: ratesWaiting, rejected: ratesRejected },
    photos: { approved: photosApproved, waiting: photosWaiting, rejected: photosRejected },
    documents: vendor.documents.length,
  };
}

export interface WaitingVendor {
  id: string;
  businessName: string;
  rates: number;
  photos: number;
  services: boolean;
  /** the oldest thing that waits */
  since: Date;
}

/** Everything vendors sent that the owner has not answered yet, longest waiting first (7.10). */
export async function listWaitingVendors(ctx: BusinessContext): Promise<WaitingVendor[]> {
  await connectDb();
  const [rates, photos, requests] = await Promise.all([
    scoped(VendorRateCard, ctx).find({ status: "pending" }),
    scoped(VendorPortfolioItem, ctx).find({ status: "pending" }),
    scoped(Vendor, ctx).find({ "serviceRequest.status": "pending" }),
  ]);
  const waiting = new Map<string, Omit<WaitingVendor, "id" | "businessName">>();
  const add = (vendorId: Types.ObjectId, at: Date, change: (w: Omit<WaitingVendor, "id" | "businessName">) => void) => {
    const id = vendorId.toHexString();
    const entry = waiting.get(id) ?? { rates: 0, photos: 0, services: false, since: at };
    if (at < entry.since) entry.since = at;
    change(entry);
    waiting.set(id, entry);
  };
  for (const r of rates) add(r.vendorId, r.createdAt, (w) => (w.rates += 1));
  for (const p of photos) add(p.vendorId, p.createdAt, (w) => (w.photos += 1));
  for (const v of requests) add(v._id, v.serviceRequest!.requestedAt, (w) => (w.services = true));
  const names = await scoped(Vendor, ctx).find({ _id: { $in: [...waiting.keys()] } });
  return names
    .map((v) => ({ id: v._id.toHexString(), businessName: v.businessName, ...waiting.get(v._id.toHexString())! }))
    .sort((a, b) => a.since.getTime() - b.since.getTime());
}

/** Every vendor, oldest first, for the owner's export. Never send this to anyone else. */
export async function allVendors(ctx: BusinessContext) {
  await connectDb();
  const rows = await scoped(Vendor, ctx).find().sort({ createdAt: 1, _id: 1 });
  return rows.map((r) => ({
    ...toProfile(r),
    status: r.status,
    registered: Boolean(r.userId),
    createdAt: r.createdAt,
    ownerNotes: r.ownerNotes ?? "",
  }));
}
