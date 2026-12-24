"use server";

import { Types } from "mongoose";
import { refresh } from "next/cache";
import { type Result, toResult } from "@/core/result";
import { type OwnerActor, requireOwner } from "@/lib/auth/guards";
import { bookingSettings, businessProfile, logoOption, logoUpload } from "./schema";
import { chooseLogo, replaceLogo, saveBookingSettings, saveBusinessProfile } from "./service";

async function asOwner(work: (owner: OwnerActor) => Promise<void>): Promise<Result<null>> {
  const result = await toResult(async () => {
    await work(await requireOwner());
    return null;
  });
  if (result.ok) refresh();
  return result;
}

export async function saveBusinessProfileAction(input: unknown): Promise<Result<null>> {
  return asOwner((owner) => saveBusinessProfile(owner, businessProfile.parse(input)));
}

export async function chooseLogoAction(option: unknown): Promise<Result<null>> {
  return asOwner((owner) => chooseLogo(owner, logoOption.parse(option)));
}

export async function replaceLogoAction(assetId: unknown): Promise<Result<null>> {
  return asOwner((owner) => replaceLogo(owner, new Types.ObjectId(logoUpload.parse(assetId))));
}

export async function saveBookingSettingsAction(input: unknown): Promise<Result<null>> {
  return asOwner((owner) => saveBookingSettings(owner, bookingSettings.parse(input)));
}
