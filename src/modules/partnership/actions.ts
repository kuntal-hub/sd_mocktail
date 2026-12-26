"use server";

import { refresh } from "next/cache";
import { requestKey } from "@/core/money-form";
import { type Result, toResult } from "@/core/result";
import { type OwnerActor, requireOwner } from "@/lib/auth/guards";
import { agreementForm, confirmDistributionForm, distributionForm, ledgerForm, partnerForm, settlementForm, voidForm } from "./schema";
import {
  addAgreement,
  addLedgerEntry,
  confirmDistribution,
  prepareDistribution,
  savePartner,
  settlePartner,
  voidAgreement,
  voidDistribution,
  voidLedgerEntry,
} from "./service";

/**
 * Partnership accounts, for the owner only (PTR-01 to PTR-05).
 */
async function asOwner<T>(work: (owner: OwnerActor) => Promise<T>): Promise<Result<T>> {
  const result = await toResult(async () => work(await requireOwner()));
  if (result.ok) refresh();
  return result;
}

/** Returns the partner's id. */
export async function savePartnerAction(input: unknown): Promise<Result<string>> {
  return asOwner((owner) => savePartner(owner, partnerForm.parse(input)));
}

export async function addAgreementAction(input: unknown): Promise<Result<string>> {
  return asOwner((owner) => addAgreement(owner, agreementForm.parse(input)));
}

export async function voidAgreementAction(input: unknown): Promise<Result<null>> {
  return asOwner(async (owner) => {
    await voidAgreement(owner, voidForm.parse(input));
    return null;
  });
}

export async function addLedgerEntryAction(key: unknown, input: unknown): Promise<Result<null>> {
  return asOwner(async (owner) => {
    await addLedgerEntry(owner, requestKey.parse(key), ledgerForm.parse(input));
    return null;
  });
}

export async function settlePartnerAction(input: unknown): Promise<Result<null>> {
  return asOwner(async (owner) => {
    await settlePartner(owner, settlementForm.parse(input));
    return null;
  });
}

export async function voidLedgerEntryAction(input: unknown): Promise<Result<null>> {
  return asOwner(async (owner) => {
    await voidLedgerEntry(owner, voidForm.parse(input));
    return null;
  });
}

/** Works out the shares and keeps them as a draft; nobody is credited yet (PTR-04). */
export async function prepareDistributionAction(input: unknown): Promise<Result<string>> {
  return asOwner((owner) => prepareDistribution(owner, distributionForm.parse(input)));
}

export async function confirmDistributionAction(input: unknown): Promise<Result<null>> {
  return asOwner(async (owner) => {
    await confirmDistribution(owner, confirmDistributionForm.parse(input));
    return null;
  });
}

export async function voidDistributionAction(input: unknown): Promise<Result<null>> {
  return asOwner(async (owner) => {
    await voidDistribution(owner, voidForm.parse(input));
    return null;
  });
}
