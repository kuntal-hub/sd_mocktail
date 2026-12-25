"use server";

import { MEDIA_PURPOSES } from "@/core/media";
import { type Result, toResult } from "@/core/result";
import { requireCustomer, requireOwner, requireVendor } from "@/lib/auth/guards";
import { enforceRateLimit } from "@/lib/rate-limit";
import type { UploadTicket } from "@/lib/storage/types";
import { uploadStart } from "./schema";
import { startUpload } from "./service";

/**
 * Signs one upload for the signed-in person. Finishing is done by the action of the screen that uses
 * the file (add a document, change the logo), so an uploaded file is never left without a purpose.
 */
export async function startUploadAction(input: unknown): Promise<Result<{ assetId: string; ticket: UploadTicket }>> {
  return toResult(async () => {
    const data = uploadStart.parse(input);
    const { by } = MEDIA_PURPOSES[data.purpose];
    if (by === "customer") {
      const customer = await requireCustomer();
      await enforceRateLimit("upload", "user", customer.userId.toHexString());
      return startUpload({ ...customer, ownerKind: "customer", ownerId: customer.customerId }, data);
    }
    if (by === "vendor") {
      const vendor = await requireVendor();
      await enforceRateLimit("upload", "user", vendor.userId.toHexString());
      return startUpload({ ...vendor, ownerKind: "vendor", ownerId: vendor.vendorId }, data);
    }
    const owner = await requireOwner();
    await enforceRateLimit("upload", "user", owner.userId.toHexString());
    return startUpload({ ...owner, ownerKind: "business", ownerId: owner.businessId }, data);
  });
}
