"use server";

import { refresh } from "next/cache";
import { type Result, toResult } from "@/core/result";
import { objectIdString } from "@/core/validation";
import { type OwnerActor, requireOwner } from "@/lib/auth/guards";
import { caseDetails, caseNotes, statusCorrection } from "./schema";
import { correctStatus, openEnquiry, saveCaseDetails, saveCaseNotes } from "./service";

/** Runs an owner's change and shows the new state when it worked. */
async function asOwner<T>(work: (owner: OwnerActor) => Promise<T>): Promise<Result<T>> {
  const result = await toResult(async () => work(await requireOwner()));
  if (result.ok) refresh();
  return result;
}

/** WF-T02. */
export async function openEnquiryAction(enquiryId: unknown): Promise<Result<void>> {
  return asOwner((owner) => openEnquiry(owner, objectIdString.parse(enquiryId)));
}

export async function saveCaseDetailsAction(input: unknown): Promise<Result<void>> {
  return asOwner((owner) => saveCaseDetails(owner, caseDetails.parse(input)));
}

export async function saveCaseNotesAction(input: unknown): Promise<Result<void>> {
  return asOwner((owner) => saveCaseNotes(owner, caseNotes.parse(input)));
}

export async function correctStatusAction(input: unknown): Promise<Result<void>> {
  return asOwner((owner) => correctStatus(owner, statusCorrection.parse(input)));
}
