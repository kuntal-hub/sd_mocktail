"use server";

import { refresh } from "next/cache";
import { requestKey } from "@/core/money-form";
import { type Result, toResult } from "@/core/result";
import { type OwnerActor, requireOwner } from "@/lib/auth/guards";
import { settleVendorForm, vendorPaymentForm, voidVendorPaymentForm } from "./schema";
import { recordVendorPayment, settleVendor, voidVendorPayment } from "./service";

/** Only the owner pays vendors; a vendor just reads their own payments. */
async function asOwner(work: (owner: OwnerActor) => Promise<void>): Promise<Result<void>> {
  const result = await toResult(async () => work(await requireOwner()));
  if (result.ok) refresh();
  return result;
}

/** `key` names one sending of the form, so a double tap is one payment. */
export async function recordVendorPaymentAction(key: unknown, input: unknown): Promise<Result<void>> {
  return asOwner(async (owner) => recordVendorPayment(owner, requestKey.parse(key), vendorPaymentForm.parse(input)));
}

export async function settleVendorAction(input: unknown): Promise<Result<void>> {
  return asOwner(async (owner) => settleVendor(owner, settleVendorForm.parse(input)));
}

export async function voidVendorPaymentAction(input: unknown): Promise<Result<void>> {
  return asOwner(async (owner) => voidVendorPayment(owner, voidVendorPaymentForm.parse(input)));
}
