import { Types } from "mongoose";
import { conflict } from "@/core/errors";
import type { BusinessContext } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { cleanText } from "@/lib/sanitize";
import { finishPhoto, type MediaOwner, removeAsset } from "@/modules/media/service";
import { recordAudit } from "@/modules/system/service";
import { isPolicy } from "./blocks";
import { SiteContent } from "./model";
import type { ContentBlockInput } from "./schema";

type OwnerContext = BusinessContext & { userId: Types.ObjectId };

const mediaOwner = (owner: OwnerContext): MediaOwner => ({
  businessId: owner.businessId,
  userId: owner.userId,
  ownerKind: "business",
  ownerId: owner.businessId,
});

/** Saves one website text (PUB-02, PUB-12, PUB-13) and removes photos that are no longer used in it. */
export async function saveContentBlock(owner: OwnerContext, input: ContentBlockInput): Promise<void> {
  const line = (value: string) => cleanText(value, { maxLength: 200 });
  const text = (value: string) => cleanText(value, { multiline: true, maxLength: 5000 });
  const after = {
    heading: { en: line(input.headingEn), bn: line(input.headingBn) },
    text: { en: text(input.textEn), bn: text(input.textBn) },
    items: input.items.map((i) => ({
      title: { en: line(i.titleEn), bn: line(i.titleBn) },
      text: { en: text(i.textEn), bn: text(i.textBn) },
      photoAssetId: i.photoId ? new Types.ObjectId(i.photoId) : null,
    })),
  };
  const unused = await withTransaction(async () => {
    const where = { businessId: owner.businessId, key: input.key };
    const before = await SiteContent.findOne(where).lean();
    if ((before?.version ?? 0) !== input.version) throw conflict();
    const reviewedAt = isPolicy(input.key) && input.reviewed ? new Date() : null;
    if (before) {
      const result = await SiteContent.updateOne(
        { _id: before._id, version: input.version },
        { $set: { ...after, reviewedAt }, $inc: { version: 1 } },
        { runValidators: true },
      );
      if (result.matchedCount === 0) throw conflict();
    } else {
      await SiteContent.create([{ ...where, createdBy: owner.userId, ...after, reviewedAt, version: 1 }]);
    }
    await recordAudit(owner, {
      actorUserId: owner.userId,
      actorRole: "owner",
      category: "content",
      action: "content.saved",
      entity: "siteContent",
      entityId: input.key,
      before: before ? { heading: before.heading, text: before.text, items: before.items.length } : null,
      after: { heading: after.heading, text: after.text, items: after.items.length },
    });
    const kept = new Set(after.items.map((i) => i.photoAssetId?.toString()));
    return (before?.items ?? []).flatMap((i) => (i.photoAssetId && !kept.has(i.photoAssetId.toString()) ? [i.photoAssetId] : []));
  });
  for (const id of unused) await removeAsset(mediaOwner(owner), id);
}

/** A photo for a person in the team list; it is attached when the list is saved. */
export const addContentPhoto = (owner: OwnerContext, assetId: Types.ObjectId) => finishPhoto(mediaOwner(owner), assetId);
