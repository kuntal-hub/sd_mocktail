"use server";

import { refresh } from "next/cache";
import type { LightboxItem } from "@/components/site/lightbox";
import { type Result, toResult } from "@/core/result";
import { objectIdString } from "@/core/validation";
import { requireCustomer } from "@/lib/auth/guards";
import { type IdeaResult, makeIdea } from "./assist";
import { findSuitablePictures } from "./queries";
import { conceptForm, ideaForm, picturesFor } from "./schema";
import { archiveConcept, saveConcept } from "./service";

/** Looks for an event (§14.1). Every action works on the signed-in customer only. */

/** Returns the id, so a new look gets its own address. */
export async function saveConceptAction(input: unknown): Promise<Result<string>> {
  const result = await toResult(async () => saveConcept(await requireCustomer(), conceptForm.parse(input)));
  if (result.ok) refresh();
  return result;
}

export async function removeConceptAction(id: unknown): Promise<Result<null>> {
  const result = await toResult(async () => {
    await archiveConcept(await requireCustomer(), objectIdString.parse(id));
    return null;
  });
  if (result.ok) refresh();
  return result;
}

/** Asks for an idea. Nothing is saved: the customer reads it first and keeps it only if they like it. */
export async function askForIdeaAction(input: unknown): Promise<Result<IdeaResult>> {
  return toResult(async () => makeIdea(await requireCustomer(), ideaForm.parse(input)));
}

export async function suitablePicturesAction(input: unknown): Promise<Result<LightboxItem[]>> {
  return toResult(async () => {
    const self = await requireCustomer();
    return findSuitablePictures(self, picturesFor.parse(input), self.locale);
  });
}
