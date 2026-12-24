"use server";

import { Types } from "mongoose";
import { refresh } from "next/cache";
import { type Result, toResult } from "@/core/result";
import { objectIdString } from "@/core/validation";
import { requireOwner, requireVendor, type VendorActor } from "@/lib/auth/guards";
import { saveVendorByOwner, updateOwnVendorDetails } from "@/modules/users/service";
import { documentForm, vendorDecision, vendorDetails, vendorRecord } from "./schema";
import { addVendorDocument, decideVendor, removeVendorDocument } from "./service";

/** The vendor's own account and documents. Every action works on the signed-in, approved vendor only. */
async function own<T>(work: (self: VendorActor) => Promise<T>): Promise<Result<T>> {
  const result = await toResult(async () => work(await requireVendor()));
  if (result.ok) refresh();
  return result;
}

export async function updateVendorDetailsAction(input: unknown): Promise<Result<"en" | "bn">> {
  return own(async (self) => {
    const data = vendorDetails.parse(input);
    await updateOwnVendorDetails(self, data);
    return data.locale;
  });
}

export async function addDocumentAction(input: unknown): Promise<Result<null>> {
  return own(async (self) => {
    const { kind, assetId } = documentForm.parse(input);
    await addVendorDocument(self, kind, new Types.ObjectId(assetId));
    return null;
  });
}

export async function removeDocumentAction(assetId: unknown): Promise<Result<null>> {
  return own(async (self) => {
    await removeVendorDocument(self, new Types.ObjectId(objectIdString.parse(assetId)));
    return null;
  });
}

/** The owner adds or changes a vendor (ADM-02.b). Returns the id. */
export async function saveVendorAction(input: unknown): Promise<Result<string>> {
  const result = await toResult(async () => {
    const owner = await requireOwner();
    return saveVendorByOwner(owner, vendorRecord.parse(input));
  });
  if (result.ok) refresh();
  return result;
}

export async function decideVendorAction(input: unknown): Promise<Result<null>> {
  const result = await toResult(async () => {
    const owner = await requireOwner();
    await decideVendor(owner, vendorDecision.parse(input));
    return null;
  });
  if (result.ok) refresh();
  return result;
}
