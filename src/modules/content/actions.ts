"use server";

import { Types } from "mongoose";
import { type Result, toResult } from "@/core/result";
import { objectIdString } from "@/core/validation";
import { requireOwner } from "@/lib/auth/guards";
import { getStorage } from "@/lib/storage";
import { changed } from "@/lib/site-cache";
import { contentBlock } from "./schema";
import { addContentPhoto, saveContentBlock } from "./service";

export async function saveContentBlockAction(input: unknown): Promise<Result<null>> {
  const result = await toResult(async () => {
    await saveContentBlock(await requireOwner(), contentBlock.parse(input));
    return null;
  });
  if (result.ok) changed("site");
  return result;
}

/** Checks an uploaded photo and makes the website's copies. Returns its id and address for the form. */
export async function addContentPhotoAction(assetId: unknown): Promise<Result<{ id: string; src: string }>> {
  return toResult(async () => {
    const photo = await addContentPhoto(await requireOwner(), new Types.ObjectId(objectIdString.parse(assetId)));
    return { id: photo._id.toHexString(), src: getStorage().publicUrl(photo.key) };
  });
}
