import { Types } from "mongoose";
import { AppError, conflict, notFound } from "@/core/errors";
import { type DocumentKind, MAX_VENDOR_DOCUMENTS } from "@/core/media";
import { type ServiceKey, VENDOR_TRANSITIONS, type VendorStatus } from "@/core/service-types";
import type { BusinessContext } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { cleanText, digitsOnly, searchKey } from "@/lib/sanitize";
import { finishUpload, type MediaOwner, removeAsset } from "@/modules/media/service";
import { notify, sendQueuedEmails } from "@/modules/notifications/service";
import { recordAudit } from "@/modules/system/service";
import { Vendor } from "./model";
import type { VendorDecision, VendorDetails, VendorRecordInput } from "./schema";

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
): Promise<{ vendorId: Types.ObjectId; linked: boolean; status: VendorStatus }> {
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
  if (linked) return { vendorId: linked._id, linked: true, status: linked.status };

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
  return { vendorId: created._id, linked: false, status: "pending" };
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

type VendorSelf = BusinessContext & { userId: Types.ObjectId; vendorId: Types.ObjectId };
const asOwnerOfFiles = (self: VendorSelf): MediaOwner => ({ ...self, ownerKind: "vendor", ownerId: self.vendorId });

/** Checks the uploaded file and adds it to the vendor's private documents (VEN-02). */
export async function addVendorDocument(self: VendorSelf, kind: DocumentKind, assetId: Types.ObjectId): Promise<void> {
  const asset = await finishUpload(asOwnerOfFiles(self), assetId, "vendor_document");
  const result = await Vendor.updateOne(
    {
      _id: self.vendorId,
      businessId: self.businessId,
      [`documents.${MAX_VENDOR_DOCUMENTS - 1}`]: { $exists: false },
    },
    { $push: { documents: { mediaAssetId: asset._id, kind, uploadedAt: new Date() } }, $inc: { version: 1 } },
    { runValidators: true },
  );
  if (result.modifiedCount === 0) {
    await removeAsset(asOwnerOfFiles(self), assetId);
    throw new AppError("QUOTA_EXCEEDED", { messageKey: "vendor.documents.full" });
  }
  await auditDocument(self, "vendor.document_added", kind);
}

/** The vendor's own papers really are deleted when they remove them; the audit log keeps that it happened. */
export async function removeVendorDocument(self: VendorSelf, assetId: Types.ObjectId): Promise<void> {
  const before = await Vendor.findOneAndUpdate(
    { _id: self.vendorId, businessId: self.businessId, "documents.mediaAssetId": assetId },
    { $pull: { documents: { mediaAssetId: assetId } }, $inc: { version: 1 } },
    { returnDocument: "before" },
  ).lean();
  if (!before) throw notFound();
  await removeAsset(asOwnerOfFiles(self), assetId);
  const kind = before.documents.find((d) => d.mediaAssetId.equals(assetId))?.kind ?? "other";
  await auditDocument(self, "vendor.document_removed", kind);
}

async function auditDocument(self: VendorSelf, action: string, kind: DocumentKind): Promise<void> {
  await recordAudit(self, {
    actorUserId: self.userId,
    actorRole: "vendor",
    category: "status",
    action,
    entity: "vendor",
    entityId: self.vendorId.toHexString(),
    after: { kind },
  });
}

type OwnerContext = BusinessContext & { userId: Types.ObjectId };

/** The owner adds or changes a vendor. One they add themselves is approved from the start (VEN-01). */
export async function saveVendorRecord(
  owner: OwnerContext,
  input: VendorRecordInput,
): Promise<{ id: Types.ObjectId; userId: Types.ObjectId | null }> {
  const businessName = cleanText(input.businessName);
  const fields = {
    businessName,
    businessNameLower: searchKey(businessName),
    contactPerson: cleanText(input.contactPerson),
    phone: input.phone,
    phoneDigits: digitsOnly(input.phone),
    serviceKeys: input.serviceKeys,
    areaNotes: cleanText(input.areaNotes),
    ownerNotes: cleanText(input.ownerNotes, { multiline: true, maxLength: 5000 }) || null,
  };
  if (!input.id) {
    await refuseTakenEmail(owner, input.email, null);
    const [created] = await Vendor.create([
      {
        businessId: owner.businessId,
        createdBy: owner.userId,
        ...fields,
        email: input.email || null,
        status: "approved",
        statusChangedAt: new Date(),
        statusChangedBy: owner.userId,
      },
    ]);
    if (!created) throw new Error("vendor was not created");
    return { id: created._id, userId: null };
  }
  const id = new Types.ObjectId(input.id);
  const before = await Vendor.findOne({ _id: id, businessId: owner.businessId }).lean();
  if (!before) throw notFound();
  const email = before.userId ? before.email : input.email || null;
  if (email !== before.email) await refuseTakenEmail(owner, input.email, id);
  const result = await Vendor.updateOne(
    { _id: id, businessId: owner.businessId, version: input.version },
    { $set: { ...fields, email }, $inc: { version: 1 } },
    { runValidators: true },
  );
  if (result.matchedCount === 0) throw conflict();
  return { id, userId: before.userId ?? null };
}

async function refuseTakenEmail(ctx: BusinessContext, email: string, except: Types.ObjectId | null): Promise<void> {
  if (!email) return;
  const taken = await Vendor.exists({
    businessId: ctx.businessId,
    email,
    archivedAt: null,
    ...(except ? { _id: { $ne: except } } : {}),
  });
  if (taken) throw new AppError("VALIDATION", { fieldErrors: { email: "validation.emailTaken" } });
}

/** Approve, reject, suspend or reactivate (VEN-01). The vendor is told only once it is really saved. */
export async function decideVendor(owner: OwnerContext, input: VendorDecision): Promise<void> {
  const allowed: readonly VendorStatus[] = VENDOR_TRANSITIONS[input.from];
  if (!allowed.includes(input.to)) throw new AppError("ILLEGAL_TRANSITION");
  const reason = input.to === "approved" ? null : cleanText(input.reason, { maxLength: 500 });
  if (reason === "") throw new AppError("VALIDATION", { fieldErrors: { reason: "validation.required" } });
  const id = new Types.ObjectId(input.id);

  const emails = await withTransaction(async () => {
    const vendor = await Vendor.findOneAndUpdate(
      { _id: id, businessId: owner.businessId, status: input.from },
      {
        $set: {
          status: input.to,
          statusReason: reason,
          statusChangedAt: new Date(),
          statusChangedBy: owner.userId,
        },
        $inc: { version: 1 },
      },
      { returnDocument: "after" },
    ).lean();
    if (!vendor) throw new AppError("ILLEGAL_TRANSITION");
    await recordAudit(owner, {
      actorUserId: owner.userId,
      actorRole: "owner",
      category: "approval",
      action: `vendor.${input.to}`,
      entity: "vendor",
      entityId: input.id,
      before: { status: input.from },
      after: { status: input.to, reason },
    });
    if (!vendor.userId) return [];
    const business = vendor.businessName;
    return input.to === "approved"
      ? notify(owner, "vendorApproved", { to: vendor.userId, params: { business }, link: "/vendor" })
      : notify(owner, input.to === "rejected" ? "vendorRejected" : "vendorSuspended", {
          to: vendor.userId,
          params: { business, reason: reason ?? "" },
          link: "/vendor",
        });
  });
  await sendQueuedEmails(owner, emails);
}
