"use server";

import { Types } from "mongoose";
import { type Result, toResult } from "@/core/result";
import { objectIdString } from "@/core/validation";
import { type OwnerActor, requireOwner, requireVendor, type VendorActor } from "@/lib/auth/guards";
import { changed } from "@/lib/site-cache";
import { moveInput } from "@/modules/pricing/order";
import { saveVendorByOwner, updateOwnVendorDetails } from "@/modules/users/service";
import { featureVendor, moveFeatured, savePublicProfile } from "./public-profile";
import {
  areasForm,
  daysForm,
  documentForm,
  featureForm,
  photoDecision,
  photoForm,
  publicProfile,
  rateDecision,
  rateForm,
  servicesDecision,
  servicesForm,
  vendorDecision,
  vendorDetails,
  vendorRecord,
} from "./schema";
import {
  addPortfolioPhoto,
  addVendorDocument,
  decidePhoto,
  decideRate,
  decideServices,
  decideVendor,
  removePortfolioPhoto,
  removeVendorDocument,
  requestServices,
  setAvailability,
  submitRate,
  updateVendorAreas,
  withdrawRate,
  withdrawServicesRequest,
} from "./service";

/** The vendor's own account and documents. Every action works on the signed-in, approved vendor only. */
async function own<T>(work: (self: VendorActor) => Promise<T>): Promise<Result<T>> {
  const result = await toResult(async () => work(await requireVendor()));
  if (result.ok) changed("vendors"); // areas and photos may stand on the website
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

export async function updateAreasAction(input: unknown): Promise<Result<null>> {
  return own(async (self) => {
    await updateVendorAreas(self, areasForm.parse(input));
    return null;
  });
}

export async function submitRateAction(input: unknown): Promise<Result<string>> {
  return own((self) => submitRate(self, rateForm.parse(input)));
}

export async function withdrawRateAction(id: unknown): Promise<Result<null>> {
  return own(async (self) => {
    await withdrawRate(self, new Types.ObjectId(objectIdString.parse(id)));
    return null;
  });
}

export async function requestServicesAction(input: unknown): Promise<Result<null>> {
  return own(async (self) => {
    await requestServices(self, servicesForm.parse(input).serviceKeys);
    return null;
  });
}

export async function withdrawServicesAction(): Promise<Result<null>> {
  return own(async (self) => {
    await withdrawServicesRequest(self);
    return null;
  });
}

export async function addPhotoAction(input: unknown): Promise<Result<null>> {
  return own(async (self) => {
    await addPortfolioPhoto(self, photoForm.parse(input));
    return null;
  });
}

export async function removePhotoAction(id: unknown): Promise<Result<null>> {
  return own(async (self) => {
    await removePortfolioPhoto(self, new Types.ObjectId(objectIdString.parse(id)));
    return null;
  });
}

export async function setAvailabilityAction(input: unknown): Promise<Result<{ daysWithWork: string[] }>> {
  return own((self) => setAvailability(self, daysForm.parse(input)));
}

async function asOwner<T>(work: (owner: OwnerActor) => Promise<T>): Promise<Result<T>> {
  const result = await toResult(async () => work(await requireOwner()));
  if (result.ok) changed("vendors");
  return result;
}

/** The owner adds or changes a vendor (ADM-02.b). Returns the id. */
export async function saveVendorAction(input: unknown): Promise<Result<string>> {
  return asOwner((owner) => saveVendorByOwner(owner, vendorRecord.parse(input)));
}

export async function decideVendorAction(input: unknown): Promise<Result<null>> {
  return asOwner(async (owner) => {
    await decideVendor(owner, vendorDecision.parse(input));
    return null;
  });
}

/** What visitors read about a vendor, and who is put forward (CMP-02, CMP-05). */
export async function savePublicProfileAction(input: unknown): Promise<Result<null>> {
  return asOwner(async (owner) => {
    await savePublicProfile(owner, publicProfile.parse(input));
    return null;
  });
}

export async function featureVendorAction(input: unknown): Promise<Result<null>> {
  return asOwner(async (owner) => {
    await featureVendor(owner, featureForm.parse(input));
    return null;
  });
}

export async function moveFeaturedAction(input: unknown): Promise<Result<void>> {
  return asOwner(async (owner) => {
    const { id, direction } = moveInput.parse(input);
    await moveFeatured(owner, id, direction);
  });
}

export async function decideRateAction(input: unknown): Promise<Result<null>> {
  return asOwner(async (owner) => {
    await decideRate(owner, rateDecision.parse(input));
    return null;
  });
}

export async function decideServicesAction(input: unknown): Promise<Result<null>> {
  return asOwner(async (owner) => {
    await decideServices(owner, servicesDecision.parse(input));
    return null;
  });
}

export async function decidePhotoAction(input: unknown): Promise<Result<null>> {
  return asOwner(async (owner) => {
    await decidePhoto(owner, photoDecision.parse(input));
    return null;
  });
}
