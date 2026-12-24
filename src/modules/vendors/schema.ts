import { z } from "zod";
import { DOCUMENT_KINDS } from "@/core/media";
import { SERVICE_KEYS, VENDOR_STATUSES } from "@/core/service-types";
import {
  emptyableText,
  objectIdString,
  optionalEmail,
  phoneIN,
  recordId,
  requiredText,
  version,
} from "@/core/validation";

/** What a vendor may change about themselves. */
export const vendorDetails = z.object({
  contactPerson: requiredText(100),
  phone: phoneIN,
  areaNotes: requiredText(500),
  locale: z.enum(["en", "bn"], "validation.required"),
  version,
});
export type VendorDetails = z.output<typeof vendorDetails>;

export const documentForm = z.object({ kind: z.enum(DOCUMENT_KINDS), assetId: objectIdString });

/** The owner's form for adding or changing a vendor (ADM-02.b). */
export const vendorRecord = z.object({
  id: recordId,
  businessName: requiredText(150),
  contactPerson: requiredText(100),
  phone: phoneIN,
  email: optionalEmail,
  serviceKeys: z.array(z.enum(SERVICE_KEYS)).min(1, "validation.chooseOne"),
  areaNotes: emptyableText(500),
  ownerNotes: emptyableText(5000),
  version,
});
export type VendorRecordInput = z.output<typeof vendorRecord>;

/** `from` is the status the owner was looking at, so a decision never lands on a changed record. */
export const vendorDecision = z.object({
  id: objectIdString,
  from: z.enum(VENDOR_STATUSES),
  to: z.enum(["approved", "rejected", "suspended"]),
  reason: emptyableText(500),
});
export type VendorDecision = z.output<typeof vendorDecision>;
