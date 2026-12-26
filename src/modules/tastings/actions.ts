"use server";

import { refresh } from "next/cache";
import { requestKey } from "@/core/money-form";
import { type Result, toResult } from "@/core/result";
import { requireCustomer, requireOwner } from "@/lib/auth/guards";
import { enforceRateLimit } from "@/lib/rate-limit";
import { tastingDayAnswer } from "./queries";
import { anotherTime, tastingAnswer, tastingDay, tastingDecline, tastingForm, tastingPaid, tastingRef } from "./schema";
import { acceptTasting, answerTasting, askAnotherTime, cancelTasting, completeTasting, declineTasting, recordTastingCharge, requestTasting } from "./service";

/** Every page that shows a tasting reads it again afterwards. */
async function run<T>(work: () => Promise<T>): Promise<Result<T>> {
  const result = await toResult(work);
  if (result.ok) refresh();
  return result;
}

export async function checkTastingDayAction(input: unknown): Promise<Result<"free" | "ask" | "taken" | "past">> {
  return toResult(async () => {
    const customer = await requireCustomer();
    const { vendorId, date } = tastingDay.parse(input);
    return tastingDayAnswer(customer, vendorId, date);
  });
}

export async function requestTastingAction(key: unknown, input: unknown): Promise<Result<null>> {
  return run(async () => {
    const customer = await requireCustomer();
    await enforceRateLimit("enquiry", "user", customer.userId.toHexString());
    await requestTasting(customer, requestKey.parse(key), tastingForm.parse(input));
    return null;
  });
}

export async function acceptTastingAction(input: unknown): Promise<Result<null>> {
  return run(async () => {
    await acceptTasting(await requireCustomer(), tastingRef.parse(input));
    return null;
  });
}

export async function askAnotherTimeAction(input: unknown): Promise<Result<null>> {
  return run(async () => {
    await askAnotherTime(await requireCustomer(), anotherTime.parse(input));
    return null;
  });
}

export async function cancelTastingAction(input: unknown): Promise<Result<null>> {
  return run(async () => {
    await cancelTasting(await requireCustomer(), tastingRef.parse(input));
    return null;
  });
}

export async function answerTastingAction(input: unknown): Promise<Result<"approved" | "proposed">> {
  return run(async () => answerTasting(await requireOwner(), tastingAnswer.parse(input)));
}

export async function declineTastingAction(input: unknown): Promise<Result<null>> {
  return run(async () => {
    await declineTasting(await requireOwner(), tastingDecline.parse(input));
    return null;
  });
}

export async function completeTastingAction(input: unknown): Promise<Result<null>> {
  return run(async () => {
    await completeTasting(await requireOwner(), tastingRef.parse(input));
    return null;
  });
}

export async function recordTastingChargeAction(key: unknown, input: unknown): Promise<Result<null>> {
  return run(async () => {
    await recordTastingCharge(await requireOwner(), requestKey.parse(key), tastingPaid.parse(input));
    return null;
  });
}