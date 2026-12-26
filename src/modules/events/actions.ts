"use server";

import { refresh } from "next/cache";
import { type Result, toResult } from "@/core/result";
import { objectIdString } from "@/core/validation";
import { type CustomerActor, requireCustomer } from "@/lib/auth/guards";
import { enforceRateLimit } from "@/lib/rate-limit";
import { type DraftSaved, draftSaveInput } from "@/modules/menus/draft";
import { deletePlanDraft, keepPackageDraft, refreshPackageDraft, saveCateringDraft, savePackageDraft } from "./service";

/* The signed-in customer's own plans. No customer id and no amount is ever taken from the browser. */

const customerWork = <T>(work: (customer: CustomerActor) => Promise<T>): Promise<Result<T>> =>
  toResult(async () => work(await requireCustomer()));

const saving = <T>(work: (customer: CustomerActor) => Promise<T>) =>
  customerWork(async (customer) => {
    await enforceRateLimit("draftSave", "user", customer.userId.toHexString());
    return work(customer);
  });

export async function saveCateringDraftAction(input: unknown): Promise<Result<DraftSaved>> {
  return saving((customer) => saveCateringDraft(customer, draftSaveInput.parse(input)));
}
export async function savePackageDraftAction(packageId: unknown, input: unknown): Promise<Result<DraftSaved>> {
  return saving((customer) => savePackageDraft(customer, objectIdString.parse(packageId), draftSaveInput.parse(input)));
}
export async function refreshPackageDraftAction(id: unknown): Promise<Result<void>> {
  return customerWork((customer) => refreshPackageDraft(customer, objectIdString.parse(id)));
}
export async function keepPackageDraftAction(id: unknown): Promise<Result<void>> {
  return customerWork((customer) => keepPackageDraft(customer, objectIdString.parse(id)));
}
export async function deletePlanDraftAction(id: unknown): Promise<Result<void>> {
  const result = await customerWork((customer) => deletePlanDraft(customer, objectIdString.parse(id)));
  if (result.ok) refresh();
  return result;
}
