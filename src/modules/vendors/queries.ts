import type { Types } from "mongoose";
import { limits } from "@/config/limits";
import { notFound } from "@/core/errors";
import type { DocumentKind } from "@/core/media";
import type { ServiceKey, VendorStatus } from "@/core/service-types";
import { objectIdString } from "@/core/validation";
import { connectDb } from "@/lib/db/mongoose";
import { personSearch } from "@/lib/db/person-search";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { mediaNames } from "@/modules/media/queries";
import { Vendor, type VendorDoc } from "./model";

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
    version: row.version,
  };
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
  };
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
