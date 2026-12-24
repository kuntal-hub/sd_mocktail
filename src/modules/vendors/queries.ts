import type { Types } from "mongoose";
import { notFound } from "@/core/errors";
import type { ServiceKey, VendorStatus } from "@/core/service-types";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { Vendor } from "./model";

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
