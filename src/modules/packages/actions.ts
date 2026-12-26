"use server";

import type { Result } from "@/core/result";
import { objectIdString } from "@/core/validation";
import { ownerAction } from "@/modules/pricing/owner-action";
import { packageImageInput, packageInput, packageStatusInput } from "./schema";
import { addPackageImage, duplicatePackage, makeMainPackageImage, removePackageImage, savePackage, setPackageStatus } from "./service";
import { Types } from "mongoose";

export async function savePackageAction(input: unknown): Promise<Result<string>> {
  return ownerAction(["packages", "pricing"], (owner) => savePackage(owner, packageInput.parse(input)));
}
export async function duplicatePackageAction(id: unknown): Promise<Result<string>> {
  return ownerAction(["packages"], (owner) => duplicatePackage(owner, objectIdString.parse(id)));
}
export async function setPackageStatusAction(input: unknown): Promise<Result<void>> {
  return ownerAction(["packages", "pricing"], (owner) => {
    const { id, status } = packageStatusInput.parse(input);
    return setPackageStatus(owner, id, status);
  });
}

async function image(input: unknown, change: typeof addPackageImage): Promise<Result<void>> {
  return ownerAction(["packages"], (owner) => {
    const { packageId, assetId } = packageImageInput.parse(input);
    return change(owner, packageId, new Types.ObjectId(assetId));
  });
}
export async function addPackageImageAction(input: unknown): Promise<Result<void>> {
  return image(input, addPackageImage);
}
export async function makeMainPackageImageAction(input: unknown): Promise<Result<void>> {
  return image(input, makeMainPackageImage);
}
export async function removePackageImageAction(input: unknown): Promise<Result<void>> {
  return image(input, removePackageImage);
}
