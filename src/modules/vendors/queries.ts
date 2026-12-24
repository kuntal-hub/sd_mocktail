import type { Types } from "mongoose";
import type { VendorStatus } from "@/core/service-types";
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
