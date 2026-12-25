"use server";

import type { Result } from "@/core/result";
import { ownerAction } from "@/modules/pricing/owner-action";
import { cateringRatesInput, cateringTypesInput } from "./schema";
import { saveCateringRates, saveCateringTypes } from "./service";

/** Both return the number of the new version. */
export async function saveCateringTypesAction(input: unknown): Promise<Result<number>> {
  return ownerAction(["pricing"], (owner) => saveCateringTypes(owner, cateringTypesInput.parse(input)));
}
export async function saveCateringRatesAction(input: unknown): Promise<Result<number>> {
  return ownerAction(["pricing"], (owner) => saveCateringRates(owner, cateringRatesInput.parse(input)));
}
