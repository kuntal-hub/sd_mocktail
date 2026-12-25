"use server";

import { Types } from "mongoose";
import type { Result } from "@/core/result";
import { objectIdString } from "@/core/validation";
import { moveInput } from "@/modules/pricing/order";
import { ownerAction } from "@/modules/pricing/owner-action";
import { categoryInput, imageInput, serviceInput, servicePriceInput, serviceStatusInput } from "./schema";
import {
  addServiceImage,
  archiveCategory,
  archiveServicePrice,
  makeMainServiceImage,
  moveCategory,
  moveService,
  removeServiceImage,
  restoreCategory,
  saveCategory,
  saveService,
  saveServicePrice,
  setServiceStatus,
} from "./service";

export async function saveCategoryAction(input: unknown): Promise<Result<string>> {
  return ownerAction(["catalog"], (owner) => saveCategory(owner, categoryInput.parse(input)));
}
export async function moveCategoryAction(input: unknown): Promise<Result<void>> {
  return ownerAction(["catalog"], (owner) => moveCategory(owner, moveInput.parse(input)));
}
export async function archiveCategoryAction(id: unknown): Promise<Result<void>> {
  return ownerAction(["catalog"], (owner) => archiveCategory(owner, objectIdString.parse(id)));
}
export async function restoreCategoryAction(id: unknown): Promise<Result<void>> {
  return ownerAction(["catalog"], (owner) => restoreCategory(owner, objectIdString.parse(id)));
}

export async function saveServiceAction(input: unknown): Promise<Result<string>> {
  return ownerAction(["catalog", "pricing"], (owner) => saveService(owner, serviceInput.parse(input)));
}
export async function moveServiceAction(input: unknown): Promise<Result<void>> {
  return ownerAction(["catalog"], (owner) => moveService(owner, moveInput.parse(input)));
}
export async function setServiceStatusAction(input: unknown): Promise<Result<void>> {
  return ownerAction(["catalog", "pricing"], (owner) => {
    const { id, status } = serviceStatusInput.parse(input);
    return setServiceStatus(owner, id, status);
  });
}

const image = (input: unknown) => {
  const { serviceId, assetId } = imageInput.parse(input);
  return [serviceId, new Types.ObjectId(assetId)] as const;
};
export async function addServiceImageAction(input: unknown): Promise<Result<void>> {
  return ownerAction(["catalog"], (owner) => addServiceImage(owner, ...image(input)));
}
export async function makeMainServiceImageAction(input: unknown): Promise<Result<void>> {
  return ownerAction(["catalog"], (owner) => makeMainServiceImage(owner, ...image(input)));
}
export async function removeServiceImageAction(input: unknown): Promise<Result<void>> {
  return ownerAction(["catalog"], (owner) => removeServiceImage(owner, ...image(input)));
}

export async function saveServicePriceAction(input: unknown): Promise<Result<string>> {
  return ownerAction(["catalog", "pricing"], (owner) => saveServicePrice(owner, servicePriceInput.parse(input)));
}
export async function archiveServicePriceAction(id: unknown): Promise<Result<void>> {
  return ownerAction(["catalog", "pricing"], (owner) => archiveServicePrice(owner, objectIdString.parse(id)));
}
