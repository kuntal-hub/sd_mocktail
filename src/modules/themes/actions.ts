"use server";

import { type Result, toResult } from "@/core/result";
import { requireOwner } from "@/lib/auth/guards";
import { changed } from "@/lib/site-cache";
import { themeForm, themeMove } from "./schema";
import { moveTheme, saveTheme } from "./service";

export async function saveThemeAction(input: unknown): Promise<Result<null>> {
  const result = await toResult(async () => {
    await saveTheme(await requireOwner(), themeForm.parse(input));
    return null;
  });
  if (result.ok) changed("themes");
  return result;
}

export async function moveThemeAction(input: unknown): Promise<Result<null>> {
  const result = await toResult(async () => {
    const owner = await requireOwner();
    const { id, direction } = themeMove.parse(input);
    await moveTheme(owner, id, direction);
    return null;
  });
  if (result.ok) changed("themes");
  return result;
}
