import { Types } from "mongoose";
import { AppError, notFound } from "@/core/errors";
import { connectDb } from "@/lib/db/mongoose";
import type { BusinessContext } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { updateVersioned } from "@/lib/db/versioned";
import { cleanText } from "@/lib/sanitize";
import { listEventTypes, listPublicCategories } from "@/modules/catalog/queries";
import { finishPhoto, finishUpload, type MediaOwner, removeAsset } from "@/modules/media/service";
import { recordAudit } from "@/modules/system/service";
import { listPublicThemes } from "@/modules/themes/queries";
import { youtubeId } from "./constants";
import { GalleryItem, type GalleryItemDoc } from "./model";
import type { BulkTagsInput, GalleryItemInput, YoutubeInput } from "./schema";

type OwnerContext = BusinessContext & { userId: Types.ObjectId };

const mediaOwner = (owner: OwnerContext): MediaOwner => ({
  businessId: owner.businessId,
  userId: owner.userId,
  ownerKind: "business",
  ownerId: owner.businessId,
});

const audit = (owner: OwnerContext, action: string, entityId: string | null, after: Record<string, unknown>) =>
  recordAudit(owner, { actorUserId: owner.userId, actorRole: "owner", category: "content", action, entity: "galleryItem", entityId, after });

type NewItem = Partial<GalleryItemDoc> & Pick<GalleryItemDoc, "kind" | "source">;

/** Adds an item to the front of the gallery. Used by uploads, the import and the sample pictures. */
export async function createGalleryItem(ctx: BusinessContext & { userId: Types.ObjectId | null }, item: NewItem): Promise<Types.ObjectId> {
  await connectDb();
  const first = await GalleryItem.findOne({ businessId: ctx.businessId }, { order: 1 }).sort({ order: 1 }).lean();
  const [row] = await GalleryItem.create([{ order: (first?.order ?? 0) - 1, ...item, businessId: ctx.businessId, createdBy: ctx.userId }]);
  if (!row) throw new Error("gallery item was not created");
  return row._id;
}

/** GAL-03: an uploaded photo or video joins the gallery unpublished. */
export async function addUploadedItem(owner: OwnerContext, assetId: Types.ObjectId, kind: "image" | "video"): Promise<string> {
  const media = mediaOwner(owner);
  const asset = kind === "image" ? await finishPhoto(media, assetId) : await finishUpload(media, assetId, "video");
  const already = asset.contentHash
    ? await GalleryItem.exists({ businessId: owner.businessId, contentHash: asset.contentHash })
    : null;
  if (already) {
    await removeAsset(media, asset._id);
    throw new AppError("DUPLICATE", { messageKey: "validation.photoTwice" });
  }
  const id = await createGalleryItem(owner, {
    kind,
    source: "upload",
    mediaAssetId: asset._id,
    contentHash: asset.contentHash ?? null,
    sourcePath: asset.name,
  });
  return id.toHexString();
}

export async function addYoutubeItem(owner: OwnerContext, input: YoutubeInput): Promise<string> {
  const id = await createGalleryItem(owner, {
    kind: "youtube",
    source: "link",
    youtubeId: youtubeId(input.address),
    title: { en: cleanText(input.titleEn, { maxLength: 150 }), bn: cleanText(input.titleBn, { maxLength: 150 }) },
  });
  return id.toHexString();
}

const ref = (id: string) => (id ? new Types.ObjectId(id) : null);

export async function saveGalleryItem(owner: OwnerContext, input: GalleryItemInput): Promise<void> {
  const line = (v: string) => cleanText(v, { maxLength: 150 });
  const text = (v: string) => cleanText(v, { multiline: true, maxLength: 500 });
  await withTransaction(async () => {
    await updateVersioned(GalleryItem, owner, input.id, input.version, {
      $set: {
        title: { en: line(input.titleEn), bn: line(input.titleBn) },
        caption: { en: text(input.captionEn), bn: text(input.captionBn) },
        eventTypeId: ref(input.eventTypeId),
        categoryIds: input.categoryIds.map((id) => new Types.ObjectId(id)),
        themeId: ref(input.themeId),
        budgetRange: input.budgetRange || null,
        guestRange: input.guestRange || null,
        eventDate: input.eventDate || null,
        featured: input.featured,
        consentNote: text(input.consentNote) || null,
      },
    });
    await audit(owner, "gallery.saved", input.id, { featured: input.featured });
  });
}

const chosen = (owner: OwnerContext, ids: string[]) => ({
  businessId: owner.businessId,
  archivedAt: null,
  _id: { $in: ids.map((id) => new Types.ObjectId(id)) },
});

/** Tags many items at once (GAL-03). Only the filled-in tags change. */
export async function tagGalleryItems(owner: OwnerContext, input: BulkTagsInput): Promise<number> {
  const set: Record<string, unknown> = {
    ...(input.eventTypeId ? { eventTypeId: ref(input.eventTypeId) } : {}),
    ...(input.themeId ? { themeId: ref(input.themeId) } : {}),
    ...(input.budgetRange ? { budgetRange: input.budgetRange } : {}),
    ...(input.guestRange ? { guestRange: input.guestRange } : {}),
    ...(input.featured ? { featured: input.featured === "yes" } : {}),
  };
  const add = input.addCategoryId ? { $addToSet: { categoryIds: ref(input.addCategoryId) } } : {};
  if (Object.keys(set).length === 0 && !input.addCategoryId) {
    throw new AppError("VALIDATION", { messageKey: "validation.chooseOne" });
  }
  return withTransaction(async () => {
    const result = await GalleryItem.updateMany(
      chosen(owner, input.ids),
      { ...(Object.keys(set).length > 0 ? { $set: set } : {}), ...add, $inc: { version: 1 } },
      { runValidators: true },
    );
    await audit(owner, "gallery.tagged", null, { items: result.matchedCount });
    return result.matchedCount;
  });
}

/** GAL-04: the owner has just stated consent and a real event; who and when is kept with each item. */
export async function publishGalleryItems(owner: OwnerContext, ids: string[]): Promise<number> {
  const now = new Date();
  return withTransaction(async () => {
    const result = await GalleryItem.updateMany(
      { ...chosen(owner, ids), status: "unpublished", isDemo: false },
      {
        $set: { status: "published", publishedAt: now, consent: true, realEventConfirmedBy: owner.userId, realEventConfirmedAt: now },
        $inc: { version: 1 },
      },
    );
    await audit(owner, "gallery.published", null, { items: result.modifiedCount });
    return result.modifiedCount;
  });
}

export async function unpublishGalleryItems(owner: OwnerContext, ids: string[]): Promise<number> {
  return withTransaction(async () => {
    const result = await GalleryItem.updateMany(
      { ...chosen(owner, ids), status: "published" },
      { $set: { status: "unpublished", publishedAt: null }, $inc: { version: 1 } },
    );
    await audit(owner, "gallery.unpublished", null, { items: result.modifiedCount });
    return result.modifiedCount;
  });
}

/** Archived items leave the website and the lists; the record and its file are kept (§19.3). */
export async function archiveGalleryItems(owner: OwnerContext, ids: string[]): Promise<number> {
  return withTransaction(async () => {
    const result = await GalleryItem.updateMany(chosen(owner, ids), {
      $set: { archivedAt: new Date(), status: "unpublished", publishedAt: null },
      $inc: { version: 1 },
    });
    if (result.matchedCount === 0) throw notFound();
    await audit(owner, "gallery.archived", null, { items: result.modifiedCount });
    return result.modifiedCount;
  });
}

export async function moveGalleryItem(owner: OwnerContext, id: string, to: "up" | "down" | "first"): Promise<void> {
  await withTransaction(async () => {
    const all = { businessId: owner.businessId, archivedAt: null };
    const row = await GalleryItem.findOne({ ...all, _id: id }, { order: 1 }).lean();
    if (!row) throw notFound();
    if (to === "first") {
      const first = await GalleryItem.findOne(all, { order: 1 }).sort({ order: 1, _id: 1 }).lean();
      if (first && !first._id.equals(row._id)) {
        await GalleryItem.updateOne({ _id: row._id }, { $set: { order: first.order - 1 }, $inc: { version: 1 } });
      }
      return;
    }
    const other = await GalleryItem.findOne(
      { ...all, order: to === "up" ? { $lt: row.order } : { $gt: row.order } },
      { order: 1 },
    )
      .sort({ order: to === "up" ? -1 : 1 })
      .lean();
    if (!other) return;
    await GalleryItem.updateOne({ _id: row._id }, { $set: { order: other.order }, $inc: { version: 1 } });
    await GalleryItem.updateOne({ _id: other._id }, { $set: { order: row.order }, $inc: { version: 1 } });
  });
}

/** Slugs from folder names and info.json → the tags of an imported or sample item. */
export async function tagsFromSlugs(
  ctx: BusinessContext,
  slugs: { eventType?: string | null; categories?: string[]; theme?: string | null },
): Promise<Pick<NewItem, "eventTypeId" | "categoryIds" | "themeId">> {
  const [eventTypes, categories, themes] = await Promise.all([listEventTypes(ctx), listPublicCategories(ctx), listPublicThemes(ctx)]);
  const idOf = (list: { id: string; slug: string }[], slug: string | null | undefined) => {
    const found = slug ? list.find((x) => x.slug === slug) : undefined;
    return found ? new Types.ObjectId(found.id) : null;
  };
  return {
    eventTypeId: idOf(eventTypes, slugs.eventType),
    categoryIds: (slugs.categories ?? []).flatMap((slug) => idOf(categories, slug) ?? []),
    themeId: idOf(themes, slugs.theme),
  };
}
