"use server";

import { Types } from "mongoose";
import type { Result } from "@/core/result";
import { objectIdString } from "@/core/validation";
import { moveInput } from "@/modules/pricing/order";
import { ownerAction } from "@/modules/pricing/owner-action";
import { bulkDishInput, dishCategoryInput, dishImageInput, dishImportInput, dishInput, quickDishInput } from "./schema";
import {
  archiveDishCategory,
  bulkEditDishes,
  type DishImportResult,
  exportDishes,
  importDishes,
  moveDishCategory,
  quickAddDish,
  saveDish,
  saveDishCategory,
  setDishArchived,
  setDishImage,
} from "./service";

export async function saveDishAction(input: unknown): Promise<Result<string>> {
  return ownerAction(["menus", "pricing"], (owner) => saveDish(owner, dishInput.parse(input)));
}
export async function quickAddDishAction(input: unknown): Promise<Result<string>> {
  return ownerAction(["menus", "pricing"], (owner) => quickAddDish(owner, quickDishInput.parse(input)));
}
export async function bulkEditDishesAction(input: unknown): Promise<Result<number>> {
  return ownerAction(["menus", "pricing"], (owner) => bulkEditDishes(owner, bulkDishInput.parse(input)));
}
export async function archiveDishAction(id: unknown): Promise<Result<void>> {
  return ownerAction(["menus", "pricing"], (owner) => setDishArchived(owner, objectIdString.parse(id), true));
}
export async function restoreDishAction(id: unknown): Promise<Result<void>> {
  return ownerAction(["menus", "pricing"], (owner) => setDishArchived(owner, objectIdString.parse(id), false));
}
export async function setDishImageAction(input: unknown): Promise<Result<void>> {
  return ownerAction(["menus"], (owner) => {
    const { dishId, assetId } = dishImageInput.parse(input);
    return setDishImage(owner, dishId, new Types.ObjectId(assetId));
  });
}
export async function removeDishImageAction(dishId: unknown): Promise<Result<void>> {
  return ownerAction(["menus"], (owner) => setDishImage(owner, objectIdString.parse(dishId), null));
}

/** The text of the CSV file; the browser saves it. */
export async function exportDishesAction(): Promise<Result<string>> {
  return ownerAction([], (owner) => exportDishes(owner));
}
export async function importDishesAction(input: unknown): Promise<Result<DishImportResult>> {
  return ownerAction(["menus", "pricing"], (owner) => {
    const { text, save } = dishImportInput.parse(input);
    return importDishes(owner, text, save);
  });
}

export async function saveDishCategoryAction(input: unknown): Promise<Result<string>> {
  return ownerAction(["menus"], (owner) => saveDishCategory(owner, dishCategoryInput.parse(input)));
}
export async function moveDishCategoryAction(input: unknown): Promise<Result<void>> {
  return ownerAction(["menus"], (owner) => moveDishCategory(owner, moveInput.parse(input)));
}
export async function archiveDishCategoryAction(id: unknown): Promise<Result<void>> {
  return ownerAction(["menus"], (owner) => archiveDishCategory(owner, objectIdString.parse(id)));
}
