import { Types } from "mongoose";
import { AppError, notFound } from "@/core/errors";
import type { BusinessContext } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { getEnv } from "@/lib/env";
import { getTranslator } from "@/lib/i18n/translator";
import { cleanText } from "@/lib/sanitize";
import { openBookingCase } from "@/modules/bookings/service";
import { getPublicService, listEventTypes, listPublicCategories, listPublicServices } from "@/modules/catalog/queries";
import { findCustomerContact } from "@/modules/customers/queries";
import { findOrCreateGuest } from "@/modules/customers/service";
import { notify, sendQueuedEmails } from "@/modules/notifications/service";
import { hashIp, issueNumber, runIdempotent } from "@/modules/system/service";
import { listPublicThemes } from "@/modules/themes/queries";
import { ContactMessage, Enquiry } from "./model";
import type { ContactInput, QuickQuoteInput } from "./schema";

/** Who sent it: a signed-in customer, or a visitor without an account. */
export interface Sender {
  userId: Types.ObjectId;
  customerId: Types.ObjectId;
}

/**
 * A quick quote (PUB-14, D-073): the enquiry as sent, its booking case, the customer record and the
 * owner's notification are saved together or not at all. Sending the same form twice returns the
 * first number.
 */
export async function submitQuickQuote(ctx: BusinessContext, input: QuickQuoteInput, sender: Sender | null): Promise<string> {
  const chosen = await readChoices(ctx, input);
  const contact = { name: cleanText(input.name, { maxLength: 100 }), phone: input.phone, email: input.email || null };

  const { number, emails } = await withTransaction(async () => {
    let queued: Types.ObjectId[] = [];
    const { resultRef } = await runIdempotent(ctx, { scope: "quick_quote", key: input.key, userId: sender?.userId ?? null }, async () => {
      const now = new Date();
      const customerId = sender?.customerId ?? (await findOrCreateGuest(ctx, { ...contact, locale: input.locale, source: "quick_quote" }));
      const { number } = await issueNumber(ctx, "ENQ", now);
      const [enquiry] = await Enquiry.create([
        {
          businessId: ctx.businessId,
          createdBy: sender?.userId ?? null,
          enquiryNumber: number,
          source: "quick_quote",
          customerId,
          contact,
          locale: input.locale,
          request: {
            eventType: named(chosen.eventType),
            eventDate: input.date || null,
            place: cleanText(input.place, { maxLength: 200 }),
            guestCount: input.guests,
            categories: chosen.categories.map(named),
            service: chosen.service && named(chosen.service),
            theme: chosen.theme && named(chosen.theme),
            dishes: chosen.dishes,
            message: cleanText(input.message, { multiline: true, maxLength: 1500 }) || null,
          },
          submittedAt: now,
        },
      ]);
      if (!enquiry) throw new Error("enquiry was not created");
      await openBookingCase(
        ctx,
        {
          userId: sender?.userId ?? null,
          enquiryNumber: number,
          enquiryId: enquiry._id,
          customerId,
          locale: input.locale,
          eventTypeId: new Types.ObjectId(chosen.eventType.id),
          eventDate: input.date || null,
          guestCount: input.guests,
          services: chosen.categories.map((c) => ({ key: c.slug, serviceId: null, categoryId: new Types.ObjectId(c.id), name: c.name })) as never,
        },
        now,
      );
      queued = await notify(ctx, "newEnquiry", {
        to: "owner",
        params: { number, name: contact.name, event: chosen.eventType.name.en },
        link: `/admin/enquiries/${enquiry._id.toHexString()}`,
      });
      return number;
    });
    return { number: resultRef, emails: queued };
  });
  await sendQueuedEmails(ctx, emails);
  return number;
}

/** What the enquiry keeps of a choice: its address and its name on that day. */
const named = ({ slug, name }: { slug: string; name: { en: string; bn: string } }) => ({ slug, name });

/** Looks up everything the visitor chose. An unknown choice is refused, never guessed or dropped. */
async function readChoices(ctx: BusinessContext, input: QuickQuoteInput) {
  const [eventTypes, categories, themes, en, bn] = await Promise.all([
    listEventTypes(ctx),
    listPublicCategories(ctx),
    listPublicThemes(ctx),
    getTranslator("en", "site"),
    getTranslator("bn", "site"),
  ]);
  const pick = <T extends { id: string; slug: string; name: { en: string; bn: string } }>(list: T[], slug: string, field: string) => {
    const found = list.find((x) => x.slug === slug);
    if (!found) throw new AppError("VALIDATION", { fieldErrors: { [field]: "validation.chooseOne" } });
    return { id: found.id, slug: found.slug, name: found.name };
  };
  const service = input.service ? (await listPublicServices(ctx)).find((s) => s.slug === input.service) : undefined;
  const known = service && (await getPublicService(ctx, service.category.slug, service.slug));
  return {
    eventType: pick(eventTypes, input.eventType, "eventType"),
    categories: [...new Set(input.services)].map((slug) => pick(categories, slug, "services")),
    theme: input.theme ? pick(themes, input.theme, "theme") : null,
    service: known ? { id: known.id, slug: known.slug, name: known.name } : null,
    dishes: [...new Set(input.dishes)].map((key) => ({ en: en(`home.plate.dishes.${key}`), bn: bn(`home.plate.dishes.${key}`) })),
  };
}

/** PUB-11: keeps the message and tells the owner. */
export async function submitContactMessage(ctx: BusinessContext, input: ContactInput, ip: string | null): Promise<void> {
  const emails = await withTransaction(async () => {
    let queued: Types.ObjectId[] = [];
    await runIdempotent(ctx, { scope: "contact", key: input.key }, async () => {
      const name = cleanText(input.name, { maxLength: 100 });
      const [row] = await ContactMessage.create([
        {
          businessId: ctx.businessId,
          name,
          phone: input.phone,
          email: input.email || null,
          message: cleanText(input.message, { multiline: true, maxLength: 2000 }),
          locale: input.locale,
          ipHash: ip ? hashIp(ip, getEnv().authSecret) : null,
        },
      ]);
      if (!row) throw new Error("message was not saved");
      queued = await notify(ctx, "newMessage", { to: "owner", params: { name }, link: "/admin/enquiries?view=messages" });
      return row._id.toHexString();
    });
    return queued;
  });
  await sendQueuedEmails(ctx, emails);
}

export async function setMessageStatus(ctx: BusinessContext, input: { id: string; status: "new" | "read" | "archived" }): Promise<void> {
  const result = await ContactMessage.updateOne(
    { _id: input.id, businessId: ctx.businessId },
    { $set: { status: input.status, archivedAt: input.status === "archived" ? new Date() : null }, $inc: { version: 1 } },
    { runValidators: true },
  );
  if (result.matchedCount === 0) throw notFound();
}

/**
 * Part of deleting an account (SEC-12): the request stays as a business record, without the person.
 * Contact messages from the same phone or email are removed completely. Call it before the customer
 * record itself is blanked.
 */
export async function forgetEnquirer(ctx: BusinessContext, customerId: Types.ObjectId): Promise<void> {
  const { email, phone } = await findCustomerContact(ctx, customerId);
  await Enquiry.updateMany(
    { businessId: ctx.businessId, customerId },
    { $set: { contact: { name: "Deleted customer", phone: null, email: null }, "request.message": null }, $inc: { version: 1 } },
  );
  const same = [...(email ? [{ email }] : []), ...(phone ? [{ phone }] : [])];
  if (same.length > 0) await ContactMessage.deleteMany({ businessId: ctx.businessId, $or: same });
}
