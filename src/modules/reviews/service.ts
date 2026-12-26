import { Types } from "mongoose";
import { notFound } from "@/core/errors";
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

/** Shows or hides a testimonial. Hiding customer reviews needs a reason and comes with Phase 8 (REV-02). */
export async function setTestimonialShown(owner: OwnerContext, input: { id: string; show: boolean; version: number }): Promise<void> {
  await withTransaction(async () => {
    await mustBeExternal(owner, input.id);
    await updateVersioned(Review, owner, input.id, input.version, { $set: { status: input.show ? "approved" : "hidden" } });
    await audit(owner, input.show ? "testimonial.shown" : "testimonial.hidden", input.id, {});
  });
}

export async function setReviewFeatured(owner: OwnerContext, input: { id: string; featured: boolean; version: number }): Promise<void> {
  await withTransaction(async () => {
    await updateVersioned(Review, owner, input.id, input.version, { $set: { featured: input.featured } });
    await audit(owner, "review.featured", input.id, { featured: input.featured });
  });
}
