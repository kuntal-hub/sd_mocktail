import { Types } from "mongoose";
import { AppError, notFound } from "@/core/errors";
import type { BusinessContext } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { getEnv } from "@/lib/env";
import { getTranslator } from "@/lib/i18n/translator";
import { cleanText } from "@/lib/sanitize";
import { tellCustomer } from "@/modules/bookings/notices";
import { findCaseChoices } from "@/modules/bookings/queries";
import {
  type CaseActor,
  type CaseService,
  loadCase,
  moveCase,
  openBookingCase,
  type OwnerContext,
  readCaseServices,
} from "@/modules/bookings/service";
import { getPublicService, listEventTypes, listPublicCategories, listPublicServices } from "@/modules/catalog/queries";
import { findCustomerContact, getCustomerRecord } from "@/modules/customers/queries";
import { findOrCreateGuest } from "@/modules/customers/service";
import { notify, sendQueuedEmails } from "@/modules/notifications/service";
import { hashIp, issueNumber, runIdempotent } from "@/modules/system/service";
import { listPublicThemes } from "@/modules/themes/queries";
import { listPublicVendors } from "@/modules/vendors/public";
import { ContactMessage, Enquiry, type EnquiryDoc } from "./model";
import type { ContactInput, OwnerEnquiryInput, QuickQuoteInput } from "./schema";

/** Who sent it: a signed-in customer, or a visitor without an account. */
export interface Sender {
  userId: Types.ObjectId;
  customerId: Types.ObjectId;
}

type EnquiryRequest = NonNullable<EnquiryDoc["request"]>;

/** A request to write down, whoever sent it and however. */
export interface NewEnquiry {
  source: EnquiryDoc["source"];
  sentBy: CaseActor;
  customerId: Types.ObjectId;
  contact: { name: string; phone: string | null; email: string | null };
  locale: "en" | "bn";
  /** exactly what was asked, with the names of that day; it never changes afterwards */
  request: EnquiryRequest;
  /** where the case starts from; the owner may correct it later */
  event: {
    typeId: Types.ObjectId | null;
    name: { en: string; bn: string };
    startTime?: string | null;
    endTime?: string | null;
    zoneId?: Types.ObjectId | null;
  };
  services: CaseService[];
  /** vendors the customer would like (CMP-04) */
  preferredVendorIds?: Types.ObjectId[];
}

export interface CreatedEnquiry {
  enquiryId: Types.ObjectId;
  bookingId: Types.ObjectId;
  /** SD-ENQ-â€¦, which the customer is shown */
  number: string;
  /** pass to sendQueuedEmails() after the commit */
  emails: Types.ObjectId[];
}

/**
 * The one way an enquiry and its booking case come into being (D-073, D-210). Every form that asks for
 * a quotation ends here: the quick quote, the owner's own form and, in Phase 6, the event wizard.
 * Call it inside the caller's transaction and inside runIdempotent(), so a double tap makes one case.
 * The owner is told about it unless the owner wrote it.
 */
export async function createEnquiry(ctx: BusinessContext, input: NewEnquiry): Promise<CreatedEnquiry> {
  const now = new Date();
  const { number } = await issueNumber(ctx, "ENQ", now);
  const { source, sentBy, customerId, contact, locale, request, event, services, preferredVendorIds = [] } = input;
  const [enquiry] = await Enquiry.create([
    { businessId: ctx.businessId, createdBy: sentBy.userId, enquiryNumber: number, source, customerId, contact, locale, request, preferredVendorIds, submittedAt: now },
  ]);
  if (!enquiry) throw new Error("enquiry was not created");
  const booking = await openBookingCase(
    ctx,
    {
      sentBy,
      enquiryNumber: number,
      enquiryId: enquiry._id,
      customerId,
      locale,
      eventTypeId: event.typeId,
      eventName: event.name,
      eventDate: request.eventDate ?? null,
      startTime: event.startTime,
      endTime: event.endTime,
      zoneId: event.zoneId ?? null,
      place: request.place,
      guestCount: request.guestCount,
      services,
    },
    now,
  );
  const emails: Types.ObjectId[] = [];
  if (sentBy.role !== "owner") {
    const told = await notify(ctx, "newEnquiry", {
      to: "owner",
      params: { number, name: contact.name, event: event.name.en },
      link: `/admin/enquiries/${enquiry._id.toHexString()}`,
    });
    emails.push(...told, ...(await tellCustomer(ctx, await loadCase(ctx, booking.id), "enquirySubmitted", { number })));
  }
  return { enquiryId: enquiry._id, bookingId: booking.id, number, emails };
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
      const customerId = sender?.customerId ?? (await findOrCreateGuest(ctx, { ...contact, locale: input.locale, source: "quick_quote" }));
      const created = await createEnquiry(ctx, {
        source: "quick_quote",
        sentBy: { role: "customer", userId: sender?.userId ?? null },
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
        } as EnquiryRequest,
        event: { typeId: new Types.ObjectId(chosen.eventType.id), name: chosen.eventType.name },
        preferredVendorIds: chosen.vendorIds,
        services: await readCaseServices(
          ctx,
          chosen.categories.map((c) => ({ categoryId: c.id, serviceId: "", fulfilment: "" })),
        ),
      });
      queued = created.emails;
      return created.number;
    });
    return { number: resultRef, emails: queued };
  });
  await sendQueuedEmails(ctx, emails);
  return number;
}

/**
 * The owner writes down a request that came by phone or in person, which is also how a quotation
 * without an enquiry begins (7.4 "blank"). It is under review from the start. Returns the booking's id.
 */
export async function recordEnquiry(owner: OwnerContext, input: OwnerEnquiryInput): Promise<string> {
  return withTransaction(async () => {
    const { resultRef } = await runIdempotent(owner, { scope: "owner_enquiry", key: input.key, userId: owner.userId }, async () => {
      const { eventTypes, categories } = await findCaseChoices(owner);
      const eventType = eventTypes.find((e) => e.id === input.eventTypeId);
      if (!eventType) throw new AppError("VALIDATION", { fieldErrors: { eventTypeId: "validation.chooseOne" } });
      const services = await readCaseServices(
        owner,
        input.categoryIds.map((categoryId) => ({ categoryId, serviceId: "", fulfilment: "" })),
      );
      const known = input.customerId ? await getCustomerRecord(owner, input.customerId) : null;
      if (input.customerId && (!known || known.anonymized)) throw notFound();
      const contact = known
        ? { name: known.name, phone: known.phone || null, email: known.email || null }
        : { name: cleanText(input.name, { maxLength: 100 }), phone: input.phone, email: input.email || null };
      const locale = known?.locale ?? input.locale;
      const customerId = known
        ? new Types.ObjectId(known.id)
        : await findOrCreateGuest(owner, { ...contact, phone: input.phone, locale, source: "owner" });
      const { bookingId } = await createEnquiry(owner, {
        source: "owner",
        sentBy: { role: "owner", userId: owner.userId },
        customerId,
        contact,
        locale,
        request: {
          eventType: named(eventType),
          eventDate: input.date || null,
          place: cleanText(input.place, { maxLength: 200 }),
          guestCount: input.guests,
          categories: categories.filter((c) => input.categoryIds.includes(c.id)).map(named),
          service: null,
          theme: null,
          dishes: [],
          message: cleanText(input.message, { multiline: true, maxLength: 1500 }) || null,
        } as unknown as EnquiryRequest,
        event: { typeId: new Types.ObjectId(eventType.id), name: eventType.name },
        services,
      });
      await moveCase(owner, await loadCase(owner, bookingId), "UNDER_REVIEW", { actor: { role: "owner", userId: owner.userId } });
      return bookingId.toHexString();
    });
    return resultRef;
  });
}
/** What the enquiry keeps of a choice: its address and its name on that day. */
const named = ({ slug, name }: { slug: string; name: { en: string; bn: string } }) => ({ slug, name });

/** Looks up everything the visitor chose. An unknown choice is refused, never guessed or dropped. */
async function readChoices(ctx: BusinessContext, input: QuickQuoteInput) {
  const [eventTypes, categories, themes, vendors, en, bn] = await Promise.all([
    listEventTypes(ctx),
    listPublicCategories(ctx),
    listPublicThemes(ctx),
    input.vendors.length > 0 ? listPublicVendors(ctx) : [],
    getTranslator("en", "site"),
    getTranslator("bn", "site"),
  ]);
  const pick = <T extends { id: string; slug: string; name: { en: string; bn: string } }>(list: T[], slug: string, field: string) => {
    const found = list.find((x) => x.slug === slug);
    if (!found) throw new AppError("VALIDATION", { fieldErrors: { [field]: "validation.chooseOne" } });
    return { id: found.id, slug: found.slug, name: found.name };
  };
  if (input.vendors.some((id) => !vendors.some((v) => v.id === id))) throw new AppError("VALIDATION", { messageKey: "compare.errors.gone" });
  const service = input.service ? (await listPublicServices(ctx)).find((s) => s.slug === input.service) : undefined;
  const known = service && (await getPublicService(ctx, service.category.slug, service.slug));
  return {
    eventType: pick(eventTypes, input.eventType, "eventType"),
    categories: [...new Set(input.services)].map((slug) => pick(categories, slug, "services")),
    theme: input.theme ? pick(themes, input.theme, "theme") : null,
    service: known ? { id: known.id, slug: known.slug, name: known.name } : null,
    vendorIds: [...new Set(input.vendors)].map((id) => new Types.ObjectId(id)),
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
