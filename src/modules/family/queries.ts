import type { Types } from "mongoose";
import { budgetLimit } from "@/core/event-budget";
import type { FamilyPermission } from "@/core/family";
import { feesTotal } from "@/core/finance";
import { sum } from "@/core/money";
import { SHARE_TOKEN } from "@/core/share";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import type { Text2 } from "@/modules/catalog/dto";
import { findPersonName } from "@/modules/customers/queries";
import { type EventFacts, eventFacts, findPlanBooking } from "@/modules/events/facts";
import { EventPlan, type EventPlanDoc } from "@/modules/events/model";
import { planOf } from "@/modules/events/plan";
import { MenuItem } from "@/modules/food/model";
import type { SavedPrice } from "@/modules/menus/draft";
import { priceOut } from "@/modules/menus/draft-server";
import { getSharedMenu, type SharedMenuView } from "@/modules/menus/queries";
import { Payment } from "@/modules/payments/model";
import { hashShareToken } from "@/modules/shares/token";
import type { ActivityKind, SuggestionStatus } from "./constants";
import { EventActivity, EventComment, FamilyMember } from "./model";
import { type EventAccess, openEvent, type Person } from "./access";

export interface OpenedEvent extends EventAccess {
  facts: EventFacts;
}

/** Everything a page of an event starts with. Throws NOT_FOUND like openEvent(). */
export async function readEvent(person: Person, eventId: string): Promise<OpenedEvent> {
  const access = await openEvent(person, eventId, "view");
  return { ...access, facts: await eventFacts(person, access.event) };
}

export interface EventRow {
  id: string;
  name: string;
  eventType: Text2 | null;
  eventDate: string | null;
  /** the host, for events of other people */
  host: string | null;
}

/** Events of others that this person helps to plan. */
export async function listSharedWithMe(person: Person): Promise<EventRow[]> {
  await connectDb();
  const members = await scoped(FamilyMember, person).find({ userId: person.userId, status: "active" });
  const events = await scoped(EventPlan, person).find({ _id: { $in: members.map((m) => m.eventId) }, status: { $ne: "archived" } }).sort({ updatedAt: -1 });
  return rowsOf(person, events, true);
}

/** This person's own events that were sent and are now a booking. Drafts have their own list. */
export async function listBookedEvents(person: Person): Promise<EventRow[]> {
  await connectDb();
  return rowsOf(person, await scoped(EventPlan, person).find({ customerId: person.customerId, status: { $in: ["submitted", "booked"] } }).sort({ updatedAt: -1 }), false);
}

/** Invitations that wait for this person's own address. */
export async function listMyInvites(person: Person & { email: string }): Promise<EventRow[]> {
  await connectDb();
  const invites = await scoped(FamilyMember, person).find({ inviteEmail: person.email.toLowerCase(), status: "invited", expiresAt: { $gt: new Date() } });
  const events = await scoped(EventPlan, person).find({ _id: { $in: invites.map((i) => i.eventId) }, status: { $ne: "archived" } });
  // The id of the invitation, not of the event: only joining opens the event.
  return (await rowsOf(person, events, true)).map((row) => ({ ...row, id: invites.find((i) => i.eventId.equals(row.id))!._id.toHexString() }));
}

const rowsOf = (ctx: BusinessContext, events: EventPlanDoc[], withHost: boolean): Promise<EventRow[]> =>
  Promise.all(
    events.map(async (event) => {
      const [{ id, name, eventType, eventDate }, host] = await Promise.all([eventFacts(ctx, event), withHost ? findPersonName(ctx, event.customerId) : null]);
      return { id, name, eventType, eventDate, host };
    }),
  );

export interface MemberRow {
  id: string;
  name: string;
  /** only the host reads addresses */
  email: string | null;
  permission: FamilyPermission;
  status: "invited" | "active";
  /** the invitation has ended without an answer */
  expired: boolean;
  me: boolean;
}

export async function listMembers(person: Person, { event, level }: EventAccess): Promise<MemberRow[]> {
  const rows = await scoped(FamilyMember, person).find({ eventId: event._id, status: { $ne: "removed" } }).sort({ createdAt: 1 });
  return rows
    .filter((m) => level === "host" || m.status === "active")
    .map((m) => ({
      id: m._id.toHexString(),
      name: m.name,
      email: level === "host" ? m.inviteEmail : null,
      permission: m.permission,
      status: m.status === "active" ? "active" : "invited",
      expired: m.status === "invited" && m.expiresAt.getTime() <= Date.now(),
      me: m.userId?.equals(person.userId) ?? false,
    }));
}

export interface RemarkRow {
  id: string;
  author: string;
  mine: boolean;
  body: string;
  dish: Text2 | null;
  status: SuggestionStatus | null;
  at: string;
}

export async function listRemarks(person: Person, event: EventPlanDoc): Promise<RemarkRow[]> {
  const rows = await scoped(EventComment, person).find({ eventId: event._id }).sort({ createdAt: -1 }).limit(200);
  const dishes = await scoped(MenuItem, person, { includeArchived: true }).find({ _id: { $in: rows.flatMap((r) => r.menuItemId ?? []) } });
  return rows.map((r) => {
    const dish = r.menuItemId && dishes.find((d) => d._id.equals(r.menuItemId!));
    return {
      id: r._id.toHexString(),
      author: r.authorName,
      mine: r.authorUserId?.equals(person.userId) ?? false,
      body: r.body,
      dish: dish ? { en: dish.nameEn, bn: dish.nameBn || dish.nameEn } : null,
      status: r.suggestionStatus ?? null,
      at: r.createdAt.toISOString(),
    };
  });
}

export interface ActivityRow {
  id: string;
  who: string;
  kind: ActivityKind;
  about: string;
  at: string;
}

export async function listActivity(ctx: BusinessContext, event: EventPlanDoc, max = 50): Promise<ActivityRow[]> {
  const rows = await EventActivity.find({ businessId: ctx.businessId, eventId: event._id }).sort({ at: -1, _id: -1 }).limit(max).lean();
  return rows.map((r) => ({ id: String(r._id), who: r.actorName, kind: r.kind, about: r.about, at: r.at.toISOString() }));
}

/** Saved menus the host shows to the family, to read (MB-07). One that was deleted is simply gone. */
export async function listFamilyMenus(ctx: BusinessContext, event: EventPlanDoc): Promise<{ id: string; menu: SharedMenuView }[]> {
  const found = await Promise.all(event.sharedMenuIds.map(async (id) => ({ id: id.toHexString(), menu: await getSharedMenu(ctx, id) })));
  return found.flatMap(({ id, menu }) => (menu ? [{ id, menu }] : []));
}

export interface EventMoney {
  budgetPaise: number | null;
  estimate: SavedPrice | null;
  agreedPaise: number | null;
  receivedPaise: number;
}

/** Null unless this person may see it: a family member only while the host shares the budget. */
export async function getEventMoney(ctx: BusinessContext, { event, money }: EventAccess): Promise<EventMoney | null> {
  if (!money) return null;
  const booking = await findPlanBooking(ctx, event);
  const paid = booking ? await scoped(Payment, ctx).find({ bookingId: booking._id, type: "payment", status: "verified" }) : [];
  return {
    budgetPaise: budgetLimit(planOf(event).budget, event.details.guestCount),
    estimate: priceOut(event.lastPrice),
    agreedPaise: booking && booking.agreedPricePaise != null ? booking.agreedPricePaise + feesTotal(booking.fees) : null,
    receivedPaise: sum(paid.map((p) => p.amountPaise!)),
  };
}

export interface InviteView {
  host: string;
  eventName: string;
  eventType: Text2 | null;
  permission: FamilyPermission;
  /** "a…@example.com": enough to know which account to use, and no more */
  sentTo: string;
}

/** An invitation that still works; null for a wrong, used or ended one alike. */
export async function getInvite(ctx: BusinessContext, token: unknown): Promise<InviteView | null> {
  if (typeof token !== "string" || !SHARE_TOKEN.test(token)) return null;
  await connectDb();
  const invite = await scoped(FamilyMember, ctx).findOne({ tokenHash: hashShareToken(token), status: { $in: ["invited", "active"] } });
  if (!invite || (invite.status === "invited" && invite.expiresAt.getTime() <= Date.now())) return null;
  const event = await scoped(EventPlan, ctx).findOne({ _id: invite.eventId as Types.ObjectId, status: { $ne: "archived" } });
  if (!event) return null;
  const facts = await eventFacts(ctx, event);
  const [user = "", domain = ""] = invite.inviteEmail.split("@");
  return {
    host: await findPersonName(ctx, event.customerId),
    eventName: facts.name,
    eventType: facts.eventType,
    permission: invite.permission,
    sentTo: `${user.slice(0, 1)}…@${domain}`,
  };
}