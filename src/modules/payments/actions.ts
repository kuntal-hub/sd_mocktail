"use server";

import { refresh } from "next/cache";
import { requestKey } from "@/core/money-form";
import { type Result, toResult } from "@/core/result";
import { type OwnerActor, requireCustomer, requireOwner } from "@/lib/auth/guards";
import { enforceRateLimit } from "@/lib/rate-limit";
import { paidForm, paymentForm, refundForm, rejectForm, verifyForm, voidPaymentForm } from "./schema";
import { recordPayment, recordRefund, rejectPayment, submitPayment, verifyPayment, voidPayment } from "./service";

/** Runs an owner's change and shows the new state when it worked. */
async function asOwner<T>(work: (owner: OwnerActor) => Promise<T>): Promise<Result<T>> {
  const result = await toResult(async () => work(await requireOwner()));
  if (result.ok) refresh();
  return result;
}

/** `key` names one sending of the form, so a double tap is one payment. */
export async function recordPaymentAction(key: unknown, input: unknown): Promise<Result<{ confirmed: boolean }>> {
  return asOwner((owner) => recordPayment(owner, requestKey.parse(key), paymentForm.parse(input)));
}

export async function verifyPaymentAction(input: unknown): Promise<Result<{ confirmed: boolean }>> {
  return asOwner((owner) => verifyPayment(owner, verifyForm.parse(input)));
}

export async function rejectPaymentAction(input: unknown): Promise<Result<void>> {
  return asOwner((owner) => rejectPayment(owner, rejectForm.parse(input)));
}

export async function recordRefundAction(key: unknown, input: unknown): Promise<Result<void>> {
  return asOwner((owner) => recordRefund(owner, requestKey.parse(key), refundForm.parse(input)));
}

export async function voidPaymentAction(input: unknown): Promise<Result<void>> {
  return asOwner((owner) => voidPayment(owner, voidPaymentForm.parse(input)));
}

/** "I have paid": only for the customer's own booking, and it counts nowhere until the owner has checked it. */
export async function submitPaymentAction(key: unknown, input: unknown): Promise<Result<void>> {
  const result = await toResult(async () => {
    const me = await requireCustomer();
    const data = paidForm.parse(input);
    await enforceRateLimit("paymentSubmit", "user", me.userId.toHexString());
    await submitPayment(me, requestKey.parse(key), data);
  });
  if (result.ok) refresh();
  return result;
}
