"use server";

import { refresh } from "next/cache";
import { requestKey } from "@/core/money-form";
import { type Result, toResult } from "@/core/result";
import { type OwnerActor, requireOwner } from "@/lib/auth/guards";
import { commissionForm, commissionPaidForm, voidCommissionForm } from "./schema";
import { addCommission, markCommissionPaid, voidCommission } from "./service";

/** Commissions are for the owner only (FIN-03). */
async function asOwner(work: (owner: OwnerActor) => Promise<unknown>): Promise<Result<null>> {
  const result = await toResult(async () => {
    await work(await requireOwner());
    return null;
  });
  if (result.ok) refresh();
  return result;
}

/** `key` names one sending of the form, so a double tap is one commission. */
export async function addCommissionAction(key: unknown, input: unknown): Promise<Result<null>> {
  return asOwner((owner) => addCommission(owner, requestKey.parse(key), commissionForm.parse(input)));
}

export async function markCommissionPaidAction(input: unknown): Promise<Result<null>> {
  return asOwner((owner) => markCommissionPaid(owner, commissionPaidForm.parse(input)));
}

export async function voidCommissionAction(input: unknown): Promise<Result<null>> {
  return asOwner((owner) => voidCommission(owner, voidCommissionForm.parse(input)));
}
