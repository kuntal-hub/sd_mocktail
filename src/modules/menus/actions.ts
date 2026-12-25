"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { type Result, toResult } from "@/core/result";
import { SHARE_DAYS } from "@/core/share";
import { emptyableText, objectIdString } from "@/core/validation";
import { type CustomerActor, requireCustomer } from "@/lib/auth/guards";
import { getEnv } from "@/lib/env";
import { enforceRateLimit } from "@/lib/rate-limit";
import { ownerAction } from "@/modules/pricing/owner-action";
import { type DraftSaved, draftSaveInput } from "./draft";
import { menuStatusInput, menuTemplateInput } from "./schema";
import {
  deleteOwnMenu,
  duplicateMenuTemplate,
  duplicateOwnMenu,
  renameOwnMenu,
  saveMenuTemplate,
  saveOwnMenu,
  setMenuStatus,
  shareOwnMenu,
} from "./service";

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

// --- The signed-in customer's own menus (MB-06). No customer id is ever taken from the browser. ---

/** Called by the builder after changes. No refresh: the page on the screen is newer than its server copy. */
export async function saveMenuAction(input: unknown): Promise<Result<DraftSaved>> {
  return toResult(async () => {
    const customer = await requireCustomer();
    await enforceRateLimit("draftSave", "user", customer.userId.toHexString());
    return saveOwnMenu(customer, draftSaveInput.parse(input));
  });
}

async function own<T>(work: (customer: CustomerActor) => Promise<T>): Promise<Result<T>> {
  const result = await toResult(async () => work(await requireCustomer()));
  if (result.ok) refresh();
  return result;
}

export async function renameMenuAction(id: unknown, name: unknown): Promise<Result<void>> {
  return own((customer) => renameOwnMenu(customer, objectIdString.parse(id), emptyableText(80).parse(name)));
}
export async function duplicateMenuAction(id: unknown): Promise<Result<string>> {
  return own((customer) => duplicateOwnMenu(customer, objectIdString.parse(id)));
}
export async function deleteMenuAction(id: unknown): Promise<Result<void>> {
  return own((customer) => deleteOwnMenu(customer, objectIdString.parse(id)));
}

/** The address of a new private link is returned this once and never again. */
export async function shareMenuAction(id: unknown, days: unknown): Promise<Result<{ url: string }>> {
  return own(async (customer) => {
    const [menu, period] = [objectIdString.parse(id), z.literal(SHARE_DAYS).parse(days)];
    await enforceRateLimit("shareCreate", "user", customer.userId.toHexString());
    return { url: `${getEnv().appUrl}/${customer.locale}/r/${await shareOwnMenu(customer, menu, period)}` };
  });
}
