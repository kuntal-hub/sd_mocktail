import { Types } from "mongoose";
import { AppError, notFound } from "@/core/errors";
import { hidingNeedsReason } from "@/core/reviews";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { updateVersioned } from "@/lib/db/versioned";
import { cleanText } from "@/lib/sanitize";
import { recordAudit } from "@/modules/system/service";
import { Review } from "./model";
import type { TestimonialInput } from "./schema";

type OwnerContext = BusinessContext & { userId: Types.ObjectId };

const audit = (owner: OwnerContext, action: string, entityId: string, after: Record<string, unknown>) =>
  recordAudit(owner, { actorUserId: owner.userId, actorRole: "owner", category: "content", action, entity: "review", entityId, after });

async function mustBeExternal(owner: OwnerContext, id: string): Promise<void> {
  const row = await scoped(Review, owner).findById(id);
  if (row?.source !== "external") throw notFound();
}

/** Adds or corrects a testimonial (REV-03). Only `external` rows can be edited; a customer's words never. */
export async function saveTestimonial(owner: OwnerContext, input: TestimonialInput): Promise<string> {
  const fields = {
    displayName: cleanText(input.name, { maxLength: 100 }),
    eventTypeId: input.eventTypeId ? new Types.ObjectId(input.eventTypeId) : null,
    text: cleanText(input.text, { multiline: true, maxLength: 1500 }),
    locale: input.locale,
    external: { date: input.date, permissionNote: cleanText(input.permissionNote, { maxLength: 300 }) },
  };
  return withTransaction(async () => {
    if (input.id) {
      await mustBeExternal(owner, input.id);
      await updateVersioned(Review, owner, input.id, input.version, { $set: fields });
      await audit(owner, "testimonial.changed", input.id, { name: fields.displayName });
      return input.id;
    }
    const [row] = await Review.create([{ ...fields, businessId: owner.businessId, createdBy: owner.userId, source: "external", status: "approved" }]);
    if (!row) throw new Error("testimonial was not created");
    await audit(owner, "testimonial.added", row._id.toHexString(), { name: fields.displayName, permissionNote: fields.external.permissionNote });
    return row._id.toHexString();
  });
}

/** Shows or hides a testimonial or a customer's review. Hiding one with few stars needs a reason, which is kept (REV-02). */
export async function setReviewShown(owner: OwnerContext, input: { id: string; show: boolean; reason?: string; version: number }): Promise<void> {
  const reason = cleanText(input.reason ?? "", { multiline: true, maxLength: 500 });
  await withTransaction(async () => {
    const row = await scoped(Review, owner).findById(input.id);
    if (!row) throw notFound();
    if (!input.show && !reason && hidingNeedsReason(row.overall ?? null)) throw new AppError("VALIDATION", { fieldErrors: { reason: "validation.required" } });
    await updateVersioned(Review, owner, input.id, input.version, {
      $set: input.show ? { status: "approved", hiddenReason: null } : { status: "hidden", hiddenReason: reason || null, featured: false },
    });
    const kind = row.source === "external" ? "testimonial" : "review";
    await audit(owner, `${kind}.${input.show ? "shown" : "hidden"}`, input.id, { ...(row.overall ? { rating: row.overall } : {}), ...(reason ? { reason } : {}) });
  });
}

/** The public answer to a customer's review; an empty one takes it away. The review itself stays as it is. */
export async function replyToReview(owner: OwnerContext, input: { id: string; text: string; version: number }): Promise<void> {
  const text = cleanText(input.text, { multiline: true, maxLength: 1000 });
  await withTransaction(async () => {
    const row = await scoped(Review, owner).findById(input.id);
    if (row?.source !== "customer") throw notFound();
    await updateVersioned(Review, owner, input.id, input.version, { $set: { reply: text ? { text, at: new Date() } : { text: null, at: null } } });
    await audit(owner, text ? "review.replied" : "review.reply_removed", input.id, text ? { text } : {});
  });
}

export async function setReviewFeatured(owner: OwnerContext, input: { id: string; featured: boolean; version: number }): Promise<void> {
  await withTransaction(async () => {
    const row = await scoped(Review, owner).findById(input.id);
    if (!row) throw notFound();
    if (input.featured && row.status !== "approved") throw new AppError("ILLEGAL_TRANSITION");
    await updateVersioned(Review, owner, input.id, input.version, { $set: { featured: input.featured } });
    await audit(owner, "review.featured", input.id, { featured: input.featured });
  });
}
