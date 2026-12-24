import type { Types } from "mongoose";
import { conflict } from "@/core/errors";
import type { ServiceKey } from "@/core/service-types";
import type { BusinessContext } from "@/lib/db/scoped";
import { cleanText, digitsOnly, searchKey } from "@/lib/sanitize";
import { Vendor } from "./model";
import type { VendorDetails } from "./schema";

export interface RegisteredVendor {
  userId: Types.ObjectId;
  businessName: string;
  contactPerson: string;
  email: string;
  phone: string;
  serviceKeys: ServiceKey[];
  areaNotes: string;
}

/**
 * Gives a newly registered vendor their profile, always `pending`: only the owner approves (VEN-01).
 * A vendor record the owner already added with this email is linked and keeps the owner's status.
 * Call inside withTransaction() with the user creation.
 */
export async function createOrLinkVendor(
  ctx: BusinessContext,
  person: RegisteredVendor,
): Promise<{ vendorId: Types.ObjectId; linked: boolean }> {
  const details = {
    userId: person.userId,
    businessName: person.businessName,
    businessNameLower: searchKey(person.businessName),
    contactPerson: person.contactPerson,
    phone: person.phone,
    phoneDigits: digitsOnly(person.phone),
    serviceKeys: person.serviceKeys,
    areaNotes: person.areaNotes,
  };
  const linked = await Vendor.findOneAndUpdate(
    { businessId: ctx.businessId, email: person.email, userId: null, archivedAt: null },
    { $set: details, $inc: { version: 1 } },
    { returnDocument: "after", sort: { createdAt: 1 }, runValidators: true },
  ).lean();
  if (linked) return { vendorId: linked._id, linked: true };

  const [created] = await Vendor.create([
    {
      businessId: ctx.businessId,
      createdBy: person.userId,
      ...details,
      email: person.email,
      status: "pending",
      statusChangedAt: new Date(),
    },
  ]);
  if (!created) throw new Error("vendor was not created");
  return { vendorId: created._id, linked: false };
}

/** What a vendor may change without asking. Name of the business and services need the owner (VEN-04). */
export async function updateVendorDetails(
  ctx: BusinessContext,
  vendorId: Types.ObjectId,
  input: VendorDetails,
): Promise<void> {
  const result = await Vendor.updateOne(
    { _id: vendorId, businessId: ctx.businessId, version: input.version },
    {
      $set: {
        contactPerson: cleanText(input.contactPerson),
        phone: input.phone,
        phoneDigits: digitsOnly(input.phone),
        areaNotes: cleanText(input.areaNotes),
      },
      $inc: { version: 1 },
    },
    { runValidators: true },
  );
  if (result.matchedCount === 0) throw conflict();
}
