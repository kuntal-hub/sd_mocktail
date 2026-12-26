"use server";

import { refresh } from "next/cache";
import { type Result, toResult } from "@/core/result";
import { objectIdString } from "@/core/validation";
import { type CustomerActor, type OwnerActor, requireCustomer, requireOwner } from "@/lib/auth/guards";
import { blockedDays, cancelDecision, cancelRefusal, cancelWish, caseDetails, caseNotes, changeDecline, changeWish, confirmReason, stageMove, statusCorrection } from "./schema";
import { askForChange, askToCancel, blockDays, correctStatus, declineChange, openDay, openEnquiry, saveCaseNotes } from "./service";
import { advanceStage, cancelCase, completeCase, confirmWithoutAdvance, declineCancellation, saveDetails } from "./stages";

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
  return asOwner((owner) => saveDetails(owner, caseDetails.parse(input)));
}

export async function saveCaseNotesAction(input: unknown): Promise<Result<void>> {
  return asOwner((owner) => saveCaseNotes(owner, caseNotes.parse(input)));
}

export async function declineChangeAction(input: unknown): Promise<Result<void>> {
  return asOwner((owner) => declineChange(owner, changeDecline.parse(input)));
}

export async function confirmWithoutAdvanceAction(input: unknown): Promise<Result<void>> {
  return asOwner((owner) => confirmWithoutAdvance(owner, confirmReason.parse(input)));
}

/** The next stage of the event itself; "COMPLETED" also finishes the vendors' work. */
export async function moveStageAction(input: unknown): Promise<Result<void>> {
  return asOwner((owner) => {
    const { to, ...booking } = stageMove.parse(input);
    return to === "COMPLETED" ? completeCase(owner, booking) : advanceStage(owner, { ...booking, to });
  });
}

export async function cancelBookingAction(input: unknown): Promise<Result<void>> {
  return asOwner((owner) => {
    const { charge, ...decision } = cancelDecision.parse(input);
    return cancelCase(owner, { ...decision, chargePaise: charge });
  });
}

export async function declineCancellationAction(input: unknown): Promise<Result<void>> {
  return asOwner((owner) => declineCancellation(owner, cancelRefusal.parse(input)));
}

/** Runs a customer's change of their own booking. */
async function asCustomer(work: (me: CustomerActor) => Promise<void>): Promise<Result<void>> {
  const result = await toResult(async () => work(await requireCustomer()));
  if (result.ok) refresh();
  return result;
}

export async function askForChangeAction(input: unknown): Promise<Result<void>> {
  return asCustomer((me) => askForChange(me, { source: "customer", userId: me.userId, customerId: me.customerId }, changeWish.parse(input)));
}

export async function askToCancelAction(input: unknown): Promise<Result<void>> {
  return asCustomer((me) => askToCancel(me, cancelWish.parse(input)));
}

export async function blockDaysAction(input: unknown): Promise<Result<void>> {
  return asOwner((owner) => blockDays(owner, blockedDays.parse(input)));
}

export async function openDayAction(id: unknown): Promise<Result<void>> {
  return asOwner((owner) => openDay(owner, objectIdString.parse(id)));
}

export async function correctStatusAction(input: unknown): Promise<Result<void>> {
  return asOwner((owner) => correctStatus(owner, statusCorrection.parse(input)));
}
