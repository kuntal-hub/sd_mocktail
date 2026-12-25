"use server";

import type { Result } from "@/core/result";
import { objectIdString } from "@/core/validation";
import { ownerAction } from "./owner-action";
import { discountInput, taxInput, zoneInput } from "./schema";
import { archiveDiscount, archiveZone, saveDiscount, saveTax, saveZone } from "./service";

export async function saveDiscountAction(input: unknown): Promise<Result<string>> {
  return ownerAction(["pricing"], (owner) => saveDiscount(owner, discountInput.parse(input)));
}
export async function archiveDiscountAction(id: unknown): Promise<Result<void>> {
  return ownerAction(["pricing"], (owner) => archiveDiscount(owner, objectIdString.parse(id)));
}
export async function saveZoneAction(input: unknown): Promise<Result<string>> {
  return ownerAction(["pricing", "zones"], (owner) => saveZone(owner, zoneInput.parse(input)));
}
export async function archiveZoneAction(id: unknown): Promise<Result<void>> {
  return ownerAction(["pricing", "zones"], (owner) => archiveZone(owner, objectIdString.parse(id)));
}
export async function saveTaxAction(input: unknown): Promise<Result<void>> {
  return ownerAction(["pricing"], (owner) => saveTax(owner, taxInput.parse(input)));
}
