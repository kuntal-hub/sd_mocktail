import { Types } from "mongoose";
import { CONCEPT_LIMITS } from "@/core/concepts";
import { AppError, notFound } from "@/core/errors";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { updateVersioned } from "@/lib/db/versioned";
import { cleanText } from "@/lib/sanitize";
import { listEventTypes, listPublicServices } from "@/modules/catalog/queries";
import { listPublicThemes } from "@/modules/themes/queries";
import { DesignConcept } from "./model";
import type { ConceptInput } from "./schema";

type Self = BusinessContext & { userId: Types.ObjectId; customerId: Types.ObjectId };

const wrong = (field: string, messageKey: string) => new AppError("VALIDATION", { fieldErrors: { [field]: messageKey } });

/** Saves a new look, or a change to one of the customer's own. Returns its id. */
export async function saveConcept(self: Self, input: ConceptInput): Promise<string> {
  await connectDb();
  const mine = input.id ? await scoped(DesignConcept, self).findOne({ _id: input.id, customerId: self.customerId }) : null;
  if (input.id && !mine) throw notFound();
  const [eventTypes, themes, services] = await Promise.all([listEventTypes(self), listPublicThemes(self), listPublicServices(self)]);
  // What was chosen before may stay when the owner no longer shows it; something new must be on the website.
  const known = (id: string, list: { id: string }[], before: Types.ObjectId | null | undefined) => !id || before?.toHexString() === id || list.some((x) => x.id === id);
  if (!known(input.eventTypeId, eventTypes, mine?.eventTypeId)) throw wrong("eventTypeId", "validation.invalid");
  if (!known(input.themeId, themes, mine?.themeId)) throw wrong("themeId", "validation.invalid");
  const kept = new Set(mine?.serviceIds.map((id) => id.toHexString()));
  const serviceIds = [...new Set(input.serviceIds)];
  if (serviceIds.some((id) => !kept.has(id) && !services.some((s) => s.id === id))) throw wrong("serviceIds", "studio.errors.serviceGone");

  const ref = (id: string) => (id ? new Types.ObjectId(id) : null);
  const long = (text: string) => cleanText(text, { multiline: true });
  const fields = {
    eventTypeId: ref(input.eventTypeId),
    themeId: ref(input.themeId),
    setting: input.setting,
    name: cleanText(input.name),
    story: long(input.story),
    palette: input.palette.map((c) => ({ name: cleanText(c.name), hex: c.hex })),
    areas: input.areas.map((a) => ({ area: a.area, text: long(a.text) })).filter((a) => a.text),
    menuMood: long(input.menuMood),
    serviceIds: serviceIds.map((id) => new Types.ObjectId(id)),
  };
  if (!fields.name) throw wrong("name", "validation.required");
  if (mine) {
    await updateVersioned(DesignConcept, self, mine._id, input.version, { $set: fields });
    return input.id;
  }
  if ((await scoped(DesignConcept, self).countDocuments({ customerId: self.customerId })) >= CONCEPT_LIMITS.perCustomer) {
    throw new AppError("QUOTA_EXCEEDED", { messageKey: "studio.errors.full" });
  }
  const [row] = await DesignConcept.create([{ businessId: self.businessId, createdBy: self.userId, customerId: self.customerId, source: input.source, ...fields }]);
  return row!._id.toHexString();
}

/** Takes a look away from its customer's list. */
export async function archiveConcept(self: Self, id: string): Promise<void> {
  await connectDb();
  const result = await DesignConcept.updateOne(
    { businessId: self.businessId, customerId: self.customerId, archivedAt: null, _id: new Types.ObjectId(id) },
    { $set: { archivedAt: new Date() }, $inc: { version: 1 } },
  );
  if (result.matchedCount === 0) throw notFound();
}

/** When a customer's personal details are removed (SEC-12). Works inside the caller's transaction. */
export async function forgetConcepts(ctx: BusinessContext, customerId: Types.ObjectId): Promise<void> {
  await DesignConcept.deleteMany({ businessId: ctx.businessId, customerId });
}
