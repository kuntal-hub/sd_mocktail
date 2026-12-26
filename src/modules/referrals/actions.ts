"use server";

import { refresh } from "next/cache";
import { type Result, toResult } from "@/core/result";
import { type OwnerActor, requireCustomer, requireOwner } from "@/lib/auth/guards";
import { enforceRateLimit } from "@/lib/rate-limit";
import { approveReward, rejectReward, saveReferralSettings } from "./rewards";
import { approveForm, codeForm, referralSettings, rejectRewardForm } from "./schema";
import { enterCode, giveCode } from "./service";

async function asOwner(work: (owner: OwnerActor) => Promise<void>): Promise<Result<null>> {
  const result = await toResult(async () => {
    await work(await requireOwner());
    return null;
  });
  if (result.ok) refresh();
  return result;
}

export async function saveReferralSettingsAction(input: unknown): Promise<Result<null>> {
  return asOwner((owner) => saveReferralSettings(owner, referralSettings.parse(input)));
}
export async function approveRewardAction(input: unknown): Promise<Result<null>> {
  return asOwner((owner) => approveReward(owner, approveForm.parse(input)));
}
export async function rejectRewardAction(input: unknown): Promise<Result<null>> {
  return asOwner((owner) => rejectReward(owner, rejectRewardForm.parse(input)));
}

/** The customer asks for their own code. */
export async function giveCodeAction(): Promise<Result<null>> {
  const result = await toResult(async () => {
    await giveCode(await requireCustomer());
    return null;
  });
  if (result.ok) refresh();
  return result;
}

/** Limited per person, so nobody can try out codes. */
export async function enterCodeAction(input: unknown): Promise<Result<null>> {
  const result = await toResult(async () => {
    const me = await requireCustomer();
    const { code } = codeForm.parse(input);
    await enforceRateLimit("referralCode", "user", me.userId.toHexString());
    await enterCode(me, code);
    return null;
  });
  if (result.ok) refresh();
  return result;
}
