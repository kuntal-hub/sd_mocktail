"use server";

import { Types } from "mongoose";
import { refresh } from "next/cache";
import { notFound } from "@/core/errors";
import { type Result, toResult } from "@/core/result";
import { objectIdString, version } from "@/core/validation";
import { getActor, type OwnerActor, requireCustomer, requireOwner } from "@/lib/auth/guards";
import { type Preview, previewQuotation } from "./queries";
import { draftCopy, draftPreview, draftSave, draftSend, draftStart, quotationAnswer, quotationShare } from "./schema";
import { answerQuotation, copyToBooking, discardDraft, markQuotationViewed, saveDraft, sendDraft, shareQuotation, startDraft } from "./service";

async function asOwner<T>(work: (owner: OwnerActor) => Promise<T>): Promise<Result<T>> {
  const result = await toResult(async () => work(await requireOwner()));
  if (result.ok) refresh();
  return result;
}

/** Returns the id of the draft. */
export async function startDraftAction(input: unknown): Promise<Result<string>> {
  return toResult(async () => startDraft(await requireOwner(), draftStart.parse(input)));
}

export async function copyToBookingAction(input: unknown): Promise<Result<string>> {
  return toResult(async () => copyToBooking(await requireOwner(), draftCopy.parse(input)));
}

/** Owner only: the answer holds costs. */
export async function previewDraftAction(input: unknown): Promise<Result<Preview>> {
  return toResult(async () => {
    const owner = await requireOwner();
    const { revisionId, input: values } = draftPreview.parse(input);
    const preview = await previewQuotation(owner, revisionId, values);
    if (!preview) throw notFound();
    return preview;
  });
}

export async function saveDraftAction(input: unknown): Promise<Result<void>> {
  return asOwner((owner) => saveDraft(owner, draftSave.parse(input)));
}

export async function discardDraftAction(revisionId: unknown, draftVersion: unknown): Promise<Result<void>> {
  return asOwner((owner) => discardDraft(owner, { revisionId: objectIdString.parse(revisionId), version: version.parse(draftVersion) }));
}

export async function sendDraftAction(input: unknown): Promise<Result<void>> {
  return asOwner((owner) => sendDraft(owner, draftSend.parse(input)));
}

/** The customer answers their own quotation. */
export async function answerQuotationAction(input: unknown): Promise<Result<void>> {
  const result = await toResult(async () => {
    const me = await requireCustomer();
    await answerQuotation(me, { userId: me.userId, customerId: me.customerId }, quotationAnswer.parse(input));
  });
  if (result.ok) refresh();
  return result;
}

/** The customer has their own quotation open. Says nothing about anyone else's. */
export async function quotationViewedAction(revisionId: unknown): Promise<void> {
  // A session that ran out meanwhile is not worth an error message.
  await toResult(async () => markQuotationViewed(await requireCustomer(), new Types.ObjectId(objectIdString.parse(revisionId))));
}

/** A private link, for the customer whose quotation it is, or for the owner to send it (QT-06). */
export async function shareQuotationAction(input: unknown): Promise<Result<{ url: string }>> {
  const result = await toResult(async () => {
    const sharer = (await getActor())?.role === "owner" ? { ...(await requireOwner()), customerId: null } : await requireCustomer();
    return shareQuotation(sharer, quotationShare.parse(input));
  });
  if (result.ok) refresh();
  return result;
}

/** The owner writes down what the customer said by phone; guests have no other way (D-213). */
export async function writeDownAnswerAction(input: unknown): Promise<Result<void>> {
  return asOwner(async (owner) => {
    await answerQuotation(owner, { userId: owner.userId, customerId: null }, quotationAnswer.parse(input));
  });
}
