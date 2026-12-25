"use server";

import { refresh } from "next/cache";
import { requestKey } from "@/core/money-form";
import { type Result, toResult } from "@/core/result";
import { requireOwner } from "@/lib/auth/guards";
import { paymentForm, voidPaymentForm } from "./schema";
import { recordPayment, voidPayment } from "./service";

/** `key` names one sending of the form, so a double tap is one payment. */
export async function recordPaymentAction(key: unknown, input: unknown): Promise<Result<{ confirmed: boolean }>> {
  const result = await toResult(async () => recordPayment(await requireOwner(), requestKey.parse(key), paymentForm.parse(input)));
  if (result.ok) refresh();
  return result;
}

export async function voidPaymentAction(input: unknown): Promise<Result<void>> {
  const result = await toResult(async () => voidPayment(await requireOwner(), voidPaymentForm.parse(input)));
  if (result.ok) refresh();
  return result;
}
