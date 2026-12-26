import { Types } from "mongoose";
import { DESIGN_LIMITS, type InvitationContent, type MenuCardContent, type Words } from "@/core/designs";
import { AppError, notFound } from "@/core/errors";
import type { ShareDays } from "@/core/share";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { cleanText } from "@/lib/sanitize";
import { EventPlan } from "@/modules/events/model";
import { finishUpload, type MediaOwner, removeAsset } from "@/modules/media/service";
import { createShareLink, forgetShareLinks } from "@/modules/shares/service";
import { SavedDesign, type SavedDesignDoc } from "./model";
import type { DesignForm } from "./schema";

/** The signed-in customer, from the session. */
type Self = BusinessContext & { userId: Types.ObjectId; customerId: Types.ObjectId };

const mine = (self: Self) => ({ businessId: self.businessId, customerId: self.customerId, archivedAt: null });
const filesOf = (self: Self): MediaOwner => ({
  businessId: self.businessId,
  userId: self.userId,
  ownerKind: "customer",
  ownerId: self.customerId,
});

const line = (w: Words): Words => ({ en: cleanText(w.en), bn: cleanText(w.bn) });
const lines = (w: Words): Words => ({ en: cleanText(w.en, { multiline: true }), bn: cleanText(w.bn, { multiline: true }) });

function cleanMenu(content: MenuCardContent): MenuCardContent {
  return {
    title: line(content.title),
    names: line(content.names),
    date: content.date,
    message: lines(content.message),
    sections: content.sections.map((s) => ({ title: line(s.title), dishes: s.dishes.map(line) })),
  };
}

function cleanInvitation(content: InvitationContent): InvitationContent {
  return {
    eventType: content.eventType,
    title: line(content.title),
    names: line(content.names),
    secondNames: line(content.secondNames),
    message: lines(content.message),
    date: content.date,
    time: content.time,
    venue: line(content.venue),
    address: lines(content.address),
    hosts: lines(content.hosts),
  };
}

/** Saves a new design, or a change to one of the customer's own. Returns its id. */
export async function saveDesign(self: Self, input: DesignForm): Promise<string> {
  await connectDb();
  const id = input.id ? new Types.ObjectId(input.id) : null;
  const current = id ? await SavedDesign.findOne({ ...mine(self), _id: id, kind: input.kind }).lean() : null;
  if (id && !current) throw notFound();
  if (current && current.version !== input.version) throw new AppError("CONFLICT");
  if (!id && (await SavedDesign.countDocuments(mine(self))) >= DESIGN_LIMITS.perCustomer) {
    throw new AppError("QUOTA_EXCEEDED", { messageKey: "designs.full" });
  }

  const replyEventId = input.kind === "invitation" ? input.replyEventId : "";
  if (replyEventId && !(await scoped(EventPlan, self).exists({ _id: replyEventId, customerId: self.customerId, status: { $ne: "archived" } }))) throw notFound();
  const wanted = input.kind === "invitation" ? input.photoId : "";
  const old = current?.photoAssetId ?? null;
  const uploaded = wanted !== "" && wanted !== old?.toHexString() ? new Types.ObjectId(wanted) : null;
  if (uploaded) await finishUpload(filesOf(self), uploaded, "design_photo");
  const fields = {
    templateKey: input.template,
    colorSet: input.colorSet,
    language: input.language,
    data: input.kind === "menu_card" ? cleanMenu(input.content) : cleanInvitation(input.content),
    photoAssetId: wanted === "" ? null : new Types.ObjectId(wanted),
    eventId: replyEventId === "" ? null : new Types.ObjectId(replyEventId),
  };
  let saved: Types.ObjectId;
  try {
    saved = current ? await change(self, current, fields) : await add(self, input.kind, fields);
  } catch (error) {
    if (uploaded) await removeAsset(filesOf(self), uploaded);
    throw error;
  }
  if (old && old.toHexString() !== wanted) await removeAsset(filesOf(self), old);
  return saved.toHexString();
}

type Fields = Pick<SavedDesignDoc, "templateKey" | "colorSet" | "language" | "data" | "photoAssetId" | "eventId">;

async function add(self: Self, kind: SavedDesignDoc["kind"], fields: Fields): Promise<Types.ObjectId> {
  const [row] = await SavedDesign.create([
    { businessId: self.businessId, createdBy: self.userId, customerId: self.customerId, kind, ...fields },
  ]);
  return row!._id;
}

async function change(self: Self, current: SavedDesignDoc, fields: Fields): Promise<Types.ObjectId> {
  const result = await SavedDesign.updateOne(
    { ...mine(self), _id: current._id, version: current.version },
    { $set: fields, $inc: { version: 1 } },
  );
  if (result.matchedCount === 0) throw new AppError("CONFLICT");
  return current._id;
}

/** Takes a design away from its customer's list and stops its links at once. */
export async function archiveDesign(self: Self, id: Types.ObjectId): Promise<void> {
  await withTransaction(async () => {
    const result = await SavedDesign.updateOne(
      { ...mine(self), _id: id },
      { $set: { archivedAt: new Date() }, $inc: { version: 1 } },
    );
    if (result.matchedCount === 0) throw notFound();
    await forgetShareLinks(self, "design", [id]);
  });
}

export async function shareDesign(self: Self, id: Types.ObjectId, days: ShareDays): Promise<{ token: string }> {
  await connectDb();
  if (!(await SavedDesign.exists({ ...mine(self), _id: id }))) throw notFound();
  return createShareLink(self, { kind: "design", resourceId: id, days });
}

/** When a customer's personal details are removed (SEC-12). Works inside the caller's transaction. */
export async function forgetDesigns(ctx: BusinessContext, customerId: Types.ObjectId): Promise<void> {
  const rows = await SavedDesign.find({ businessId: ctx.businessId, customerId }, { _id: 1 }).lean();
  await forgetShareLinks(ctx, "design", rows.map((r) => r._id));
  await SavedDesign.deleteMany({ businessId: ctx.businessId, customerId });
}
