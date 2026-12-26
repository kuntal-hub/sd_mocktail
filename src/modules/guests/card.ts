import "server-only";
import type { Types } from "mongoose";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { type QrPicture, qrPicture } from "@/lib/qr";
import type { Text2 } from "@/modules/catalog/dto";
import { eventFacts } from "@/modules/events/facts";
import { EventPlan } from "@/modules/events/model";
import { invitationReplyUrl } from "./queries";

/** The reply link of an event as it stands on an invitation card, for each language a card can have. */
export type CardReplies = Record<"en" | "bn", { url: string; qr: QrPicture }>;

export function cardReplies(url: (locale: "en" | "bn") => string): CardReplies {
  const one = (locale: "en" | "bn") => ({ url: url(locale), qr: qrPicture(url(locale)) });
  return { en: one("en"), bn: one("bn") };
}

export interface CardEvent {
  id: string;
  name: string;
  eventType: Text2 | null;
  eventDate: string | null;
  startTime: string | null;
  /** null while the event has no reply link */
  links: CardReplies | null;
}

/** The customer's own events that are still to come, for the choice in the invitation editor. */
export async function listCardEvents(customer: BusinessContext & { customerId: Types.ObjectId }): Promise<CardEvent[]> {
  await connectDb();
  const rows = await scoped(EventPlan, customer).find({ customerId: customer.customerId, status: { $ne: "archived" } }).sort({ updatedAt: -1 });
  const events = await Promise.all(rows.map(async (row) => ({ row, facts: await eventFacts(customer, row) })));
  return events
    .filter(({ facts }) => facts.stage !== "over" && facts.stage !== "cancelled")
    .map(({ row, facts }) => ({
      id: facts.id,
      name: facts.name,
      eventType: facts.eventType,
      eventDate: facts.eventDate,
      startTime: facts.startTime,
      links: row.replyLink ? cardReplies((locale) => invitationReplyUrl(row, locale)!) : null,
    }));
}
