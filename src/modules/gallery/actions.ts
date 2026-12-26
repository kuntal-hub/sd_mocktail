"use server";

import { Types } from "mongoose";
import { type Result, toResult } from "@/core/result";
import { objectIdString } from "@/core/validation";
import { type OwnerActor, requireOwner } from "@/lib/auth/guards";
import { changed } from "@/lib/site-cache";
import { bulkTags, chosenItems, galleryItemForm, moveItem, publishItems, youtubeForm } from "./schema";
import {
  addUploadedItem,
  addYoutubeItem,
  archiveGalleryItems,
  moveGalleryItem,
  publishGalleryItems,
  saveGalleryItem,
  tagGalleryItems,
  unpublishGalleryItems,
} from "./service";

/** Every gallery change is the owner's, and the website shows it at once (GAL-03). */
async function asOwner<T>(work: (owner: OwnerActor) => Promise<T>): Promise<Result<T>> {
  const result = await toResult(async () => work(await requireOwner()));
  if (result.ok) changed("gallery");
  return result;
}

export async function addPhotoAction(assetId: unknown): Promise<Result<string>> {
  return asOwner((owner) => addUploadedItem(owner, new Types.ObjectId(objectIdString.parse(assetId)), "image"));
}

export async function addVideoAction(assetId: unknown): Promise<Result<string>> {
  return asOwner((owner) => addUploadedItem(owner, new Types.ObjectId(objectIdString.parse(assetId)), "video"));
}

export async function addYoutubeAction(input: unknown): Promise<Result<string>> {
  return asOwner((owner) => addYoutubeItem(owner, youtubeForm.parse(input)));
}

export async function saveGalleryItemAction(input: unknown): Promise<Result<null>> {
  return asOwner(async (owner) => {
    await saveGalleryItem(owner, galleryItemForm.parse(input));
    return null;
  });
}

export async function tagGalleryItemsAction(input: unknown): Promise<Result<number>> {
  return asOwner((owner) => tagGalleryItems(owner, bulkTags.parse(input)));
}

export async function publishGalleryItemsAction(input: unknown): Promise<Result<number>> {
  return asOwner((owner) => publishGalleryItems(owner, publishItems.parse(input).ids));
}

export async function unpublishGalleryItemsAction(input: unknown): Promise<Result<number>> {
  return asOwner((owner) => unpublishGalleryItems(owner, chosenItems.parse(input).ids));
}

export async function archiveGalleryItemsAction(input: unknown): Promise<Result<number>> {
  return asOwner((owner) => archiveGalleryItems(owner, chosenItems.parse(input).ids));
}

export async function moveGalleryItemAction(input: unknown): Promise<Result<null>> {
  return asOwner(async (owner) => {
    const { id, to } = moveItem.parse(input);
    await moveGalleryItem(owner, id, to);
    return null;
  });
}
