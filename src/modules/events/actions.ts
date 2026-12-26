"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import type { DayAnswer } from "@/core/availability";
import { type Result, toResult } from "@/core/result";
import { SHARE_DAYS } from "@/core/share";
import { localDate, objectIdString } from "@/core/validation";
import { type CustomerActor, requireCustomer } from "@/lib/auth/guards";
import { requestInfo } from "@/lib/auth/request";
import { getEnv } from "@/lib/env";
import { enforceRateLimit } from "@/lib/rate-limit";
import { checkDate } from "@/modules/bookings/availability";
import { getBusinessContext } from "@/modules/business/queries";
import { type DraftSaved, draftSaveInput } from "@/modules/menus/draft";
import { type PlanSent, sendPlan } from "./send";
import {
  deletePlanDraft,
  keepPackageDraft,
  refreshPackageDraft,
  saveCateringDraft,
  saveEventPlan,
  savePackageDraft,
  saveServicePlan,
  shareOwnPlan,
  wishVendor,
} from "./service";

/* The signed-in customer's own plans. No customer id and no amount is ever taken from the browser. */

const customerWork = <T>(work: (customer: CustomerActor) => Promise<T>): Promise<Result<T>> =>
  toResult(async () => work(await requireCustomer()));

const saving = <T>(work: (customer: CustomerActor) => Promise<T>) =>
  customerWork(async (customer) => {
    await enforceRateLimit("draftSave", "user", customer.userId.toHexString());
    return work(customer);
  });

export async function saveEventPlanAction(input: unknown): Promise<Result<DraftSaved>> {
  return saving((customer) => saveEventPlan(customer, draftSaveInput.parse(input)));
}
export async function saveServicePlanAction(input: unknown): Promise<Result<DraftSaved>> {
  return saving((customer) => saveServicePlan(customer, draftSaveInput.parse(input)));
}

const sendInput = z.object({
  id: objectIdString,
  version: z.number().int().nonnegative(),
  shown: draftSaveInput.shape.shown,
  locale: z.enum(["en", "bn"]),
});
/** Asks for a quotation (BME-06). Repeating it returns the first answer. */
export async function sendPlanAction(input: unknown): Promise<Result<PlanSent>> {
  return customerWork(async (customer) => {
    const values = sendInput.parse(input);
    await enforceRateLimit("enquiry", "user", customer.userId.toHexString());
    return sendPlan(customer, values);
  });
}

/** Open to everyone, like the builder (BME-05). It says only whether to ask, never why. */
export async function checkDayAction(date: unknown): Promise<Result<DayAnswer>> {
  return toResult(async () => {
    const day = localDate.parse(date);
    const { ip } = requestInfo(await headers());
    if (ip) await enforceRateLimit("draftSave", "ip", ip);
    return checkDate(await getBusinessContext(), day);
  });
}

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
/** The address of a new private link is returned this once and never again. */
export async function sharePlanAction(id: unknown, days: unknown): Promise<Result<{ url: string }>> {
  return customerWork(async (customer) => {
    const [plan, period] = [objectIdString.parse(id), z.literal(SHARE_DAYS).parse(days)];
    await enforceRateLimit("shareCreate", "user", customer.userId.toHexString());
    return { url: `${getEnv().appUrl}/${customer.locale}/r/${await shareOwnPlan(customer, plan, period)}` };
  });
}
const wishInput = z.object({ eventId: objectIdString, vendorId: objectIdString, on: z.boolean() });
/** A vendor from the comparison goes to one of the customer's own events, or comes off it (CMP-04). */
export async function wishVendorAction(input: unknown): Promise<Result<void>> {
  const result = await customerWork((customer) => {
    const { eventId, vendorId, on } = wishInput.parse(input);
    return wishVendor(customer, eventId, vendorId, on);
  });
  if (result.ok) refresh();
  return result;
}
export async function deletePlanDraftAction(id: unknown): Promise<Result<void>> {
  const result = await customerWork((customer) => deletePlanDraft(customer, objectIdString.parse(id)));
  if (result.ok) refresh();
  return result;
}
