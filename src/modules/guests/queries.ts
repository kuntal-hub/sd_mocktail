import { SHARE_TOKEN } from "@/core/share";
import { type EventStage, type FoodWish, type GuestReply, type GuestStatus, guestStatus, MAX_PARTY } from "@/core/guests";
import { toLocalDate } from "@/core/dates";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import type { Text2 } from "@/modules/catalog/dto";
import { eventFacts } from "@/modules/events/facts";
import { EventPlan, type EventPlanDoc } from "@/modules/events/model";
import { hashShareToken } from "@/modules/shares/token";
import { EventGuest, type EventGuestDoc } from "./model";
import { replyToken, replyUrl } from "./token";

export interface GuestRow {
  id: string;
  version: number;
  name: string;
  phone: string;
  group: string;
  invited: number | null;
  status: GuestStatus;
  reply: (GuestReply & { food: FoodWish; message: string; at: string; by: "guest" | "host" }) | null;
  fromInvitation: boolean;
  checkedInCount: number | null;
}

/** The caller has opened the event with openEvent(). */
export async function listGuests(ctx: BusinessContext, event: Pick<EventPlanDoc, "_id">): Promise<GuestRow[]> {
  await connectDb();
  const rows = await scoped(EventGuest, ctx).find({ eventId: event._id }).sort({ group: 1, nameLower: 1, _id: 1 });
  return rows.map(toRow);
}

export const toRow = (g: EventGuestDoc): GuestRow => ({
  id: g._id.toHexString(),
  version: g.version,
  name: g.name,
  phone: g.phone,
  group: g.group,
  invited: g.invited ?? null,
  status: guestStatus({ sharedAt: g.sharedAt, openedAt: g.openedAt, reply: g.reply ?? null }),
  reply: g.reply
    ? { attending: g.reply.attending, count: g.reply.count, food: g.reply.food, message: g.reply.message, at: g.reply.at.toISOString(), by: g.reply.by }
    : null,
  fromInvitation: g.fromInvitation,
  checkedInCount: g.checkedInCount ?? null,
});

/** The address that stands on invitations of this event, or null while there is none. */
export const invitationReplyUrl = (event: Pick<EventPlanDoc, "_id" | "replyLink">, locale: "en" | "bn"): string | null =>
  event.replyLink ? replyUrl(locale, replyToken("event", event._id.toHexString(), event.replyLink.nonce)) : null;

export interface ReplyTarget {
  event: EventPlanDoc;
  /** null for the address on an invitation: the person says who they are */
  guest: EventGuestDoc | null;
}

/** What a private address leads to; null for a wrong, old or ended one alike (SEC-02). */
export async function findReplyTarget(ctx: BusinessContext, token: unknown): Promise<ReplyTarget | null> {
  if (typeof token !== "string" || !SHARE_TOKEN.test(token)) return null;
  await connectDb();
  const tokenHash = hashShareToken(token);
  const guest = (await scoped(EventGuest, ctx).findOne({ tokenHash })) as EventGuestDoc | null;
  const event = await scoped(EventPlan, ctx).findOne({ ...(guest ? { _id: guest.eventId } : { "replyLink.tokenHash": tokenHash }), status: { $ne: "archived" } });
  return event && { event, guest };
}

/** What a guest reads: the event in short, and their own answer. Nothing about other guests, money or the booking. */
export interface ReplyPage {
  eventName: string;
  eventType: Text2 | null;
  eventDate: string | null;
  startTime: string | null;
  endTime: string | null;
  place: string;
  /** null through an invitation */
  guest: { name: string; reply: { attending: boolean; count: number; food: FoodWish; message: string } | null } | null;
  maxPeople: number;
  state: "open" | "over" | "cancelled";
}

export function replyState(stage: EventStage, eventDate: string | null, today = toLocalDate()): ReplyPage["state"] {
  if (stage === "cancelled") return "cancelled";
  return stage === "over" || (eventDate !== null && eventDate < today) ? "over" : "open";
}

/** A family that was invited with a number answers up to that number; everyone else up to MAX_PARTY. */
export const mostPeople = (guest: Pick<EventGuestDoc, "invited"> | null): number => guest?.invited ?? MAX_PARTY;

export async function getReplyPage(ctx: BusinessContext, token: unknown): Promise<ReplyPage | null> {
  const target = await findReplyTarget(ctx, token);
  if (!target) return null;
  const { event, guest } = target;
  const facts = await eventFacts(ctx, event);
  return {
    eventName: facts.name,
    eventType: facts.eventType,
    eventDate: facts.eventDate,
    startTime: facts.startTime,
    endTime: facts.endTime,
    place: facts.place,
    guest: guest && {
      name: guest.name,
      reply: guest.reply ? { attending: guest.reply.attending, count: guest.reply.count, food: guest.reply.food, message: guest.reply.message } : null,
    },
    maxPeople: mostPeople(guest),
    state: replyState(facts.stage, facts.eventDate),
  };
}