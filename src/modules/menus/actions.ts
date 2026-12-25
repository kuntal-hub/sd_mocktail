"use server";

import type { Result } from "@/core/result";
import { objectIdString } from "@/core/validation";
import { ownerAction } from "@/modules/pricing/owner-action";
import { menuStatusInput, menuTemplateInput } from "./schema";
import { duplicateMenuTemplate, saveMenuTemplate, setMenuStatus } from "./service";

export async function saveMenuTemplateAction(input: unknown): Promise<Result<string>> {
  return ownerAction(["menus"], (owner) => saveMenuTemplate(owner, menuTemplateInput.parse(input)));
}
export async function duplicateMenuTemplateAction(id: unknown): Promise<Result<string>> {
  return ownerAction(["menus"], (owner) => duplicateMenuTemplate(owner, objectIdString.parse(id)));
}
export async function setMenuStatusAction(input: unknown): Promise<Result<void>> {
  return ownerAction(["menus"], (owner) => {
    const { id, status } = menuStatusInput.parse(input);
    return setMenuStatus(owner, id, status);
  });
}
