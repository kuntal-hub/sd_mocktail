import { Types } from "mongoose";
import { countStep, MAX_GUEST_ROWS, guestTotals, type NewGuest } from "@/core/guests";
import { AppError, conflict, notFound } from "@/core/errors";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { updateVersioned } from "@/lib/db/versioned";
import { cleanText, searchKey } from "@/lib/sanitize";
import { askForChange, changeCase, loadCase } from "@/modules/bookings/service";
import { tellOwner } from "@/modules/bookings/notices";
import { findPersonName } from "@/modules/customers/queries";
import { eventFacts } from "@/modules/events/facts";
import { EventPlan, type EventPlanDoc } from "@/modules/events/model";
import { setDraftGuests } from "@/modules/events/service";
import { openEvent, type Person } from "@/modules/family/access";
import { logActivity } from "@/modules/family/activity";
import { sendQueuedEmails } from "@/modules/notifications/service";
import { EventGuest, type EventGuestDoc } from "./model";
import { findReplyTarget, mostPeople, replyState, toRow } from "./queries";
import type { GuestInput, ReplyInput } from "./schema";
import { newReplyLink, replyToken, replyUrl } from "./token";

/* The guest list of one event (§14.6). The host and family members who may edit write to it. */

const same = (g: Pick<NewGuest, "name" | "phone">) => `${searchKey(g.name)}|${g.phone}`;
const fields = (g: NewGuest) => {
  const name = cleanText(g.name, { maxLength: 120 });
  if (!name) throw new AppError("VALIDATION", { fieldErrors: { name: "validation.required" } });
  return { name, nameLower: searchKey(name), phone: g.phone, group: cleanText(g.group, { maxLength: 60 }), invited: g.invited };
};

function newRow(ctx: BusinessContext, eventId: Types.ObjectId, guest: NewGuest, createdBy: Types.ObjectId | null) {
  const _id = new Types.ObjectId();
  const { nonce, tokenHash } = newReplyLink("guest", _id.toHexString());
  return { _id, businessId: ctx.businessId, createdBy, eventId, ...fields(guest), linkNonce: nonce, tokenHash };
}

/** Makes changes to the list of one event wait for each other, so the limit and "already there" hold. */
async function lockList(event: EventPlanDoc): Promise<void> {
  await EventPlan.updateOne({ _id: event._id, businessId: event.businessId }, { $set: { guestsChangedAt: new Date() } });
}

/** Adds guests; a name with the same phone that is already on the list is left out and counted. */
export async function addGuests(person: Person, eventId: string, guests: NewGuest[]): Promise<{ added: number; skipped: number }> {
  const { event } = await openEvent(person, eventId, "edit");
  return withTransaction(async () => {
    await lockList(event);
    const have = await scoped(EventGuest, person).find({ eventId: event._id });
    const seen = new Set(have.map(same));
    const fresh = guests.filter((g) => !seen.has(same(g)) && seen.add(same(g)));
    if (have.length + fresh.length > MAX_GUEST_ROWS) throw new AppError("QUOTA_EXCEEDED", { messageKey: "guests.errors.tooMany", values: { max: MAX_GUEST_ROWS } });
    if (fresh.length > 0) {
      await EventGuest.insertMany(fresh.map((g) => newRow(person, event._id, g, person.userId)));
      await logActivity(person, event._id, "guests_added", String(fresh.length));
    }
    return { added: fresh.length, skipped: guests.length - fresh.length };
  });
}

export async function saveGuest(person: Person, input: GuestInput): Promise<void> {
  const { event } = await openEvent(person, input.eventId, "edit");
  if (!input.id) {
    const { added } = await addGuests(person, input.eventId, [input]);
    if (added === 0) throw new AppError("DUPLICATE", { messageKey: "guests.errors.already" });
    return;
  }
  await mine(person, event, input.id);
  await updateVersioned<EventGuestDoc>(EventGuest, person, input.id, input.version, { $set: fields(input) });
}

async function mine(ctx: BusinessContext, event: EventPlanDoc, id: string): Promise<EventGuestDoc> {
  const row = await scoped(EventGuest, ctx).findOne({ _id: id, eventId: event._id });
  if (!row) throw notFound();
  return row as EventGuestDoc;
}

const change = async (ctx: BusinessContext, guest: EventGuestDoc, set: object): Promise<void> => {
  const done = await EventGuest.updateOne({ _id: guest._id, businessId: ctx.businessId, archivedAt: null }, { $set: set, $inc: { version: 1 } }, { runValidators: true });
  if (done.matchedCount === 0) throw notFound();
};

/** Off the list; the private address stops at once. */
export async function removeGuest(person: Person, eventId: string, id: string): Promise<void> {
  const { event } = await openEvent(person, eventId, "edit");
  await withTransaction(async () => {
    const guest = await mine(person, event, id);
    await change(person, guest, { archivedAt: new Date() });
    await logActivity(person, event._id, "guest_removed", guest.name);
  });
}

/** The address to send to one guest. Asking for it is what makes the status "Link shared" (§14.6). */
export async function shareGuestLink(person: Person, eventId: string, id: string): Promise<string> {
  const { event } = await openEvent(person, eventId, "edit");
  const guest = await mine(person, event, id);
  if (!guest.sharedAt) await change(person, guest, { sharedAt: new Date() });
  return replyUrl(person.locale, replyToken("guest", id, guest.linkNonce));
}

/** An answer somebody gave by phone. It replaces what the guest wrote before, and says who wrote it down. */
export async function writeDownReply(person: Person, eventId: string, id: string, reply: ReplyInput | null): Promise<void> {
  const { event } = await openEvent(person, eventId, "edit");
  await change(person, await mine(person, event, id), { reply: reply && stored(reply, "host") });
}

const stored = (reply: ReplyInput, by: "guest" | "host") => ({
  ...reply,
  message: cleanText(reply.message, { multiline: true, maxLength: 500 }),
  at: new Date(),
  by,
});

/** On the day: how many of them have come. Null takes it back. */
export async function checkInGuest(person: Person, eventId: string, id: string, count: number | null): Promise<void> {
  const { event } = await openEvent(person, eventId, "edit");
  await change(person, await mine(person, event, id), { checkedInCount: count, checkedInAt: count === null ? null : new Date() });
}

/** The address for invitations: anyone who has the card can answer. Making a new one ends the old one. */
export async function makeInvitationLink(person: Person, eventId: string, renew: boolean): Promise<string> {
  const { event } = await openEvent(person, eventId, "edit");
  if (event.replyLink && !renew) return replyToken("event", eventId, event.replyLink.nonce);
  const link = newReplyLink("event", eventId);
  await EventPlan.updateOne({ _id: event._id, businessId: person.businessId }, { $set: { replyLink: link } });
  return replyToken("event", eventId, link.nonce);
}

export async function stopInvitationLink(person: Person, eventId: string): Promise<void> {
  const { event } = await openEvent(person, eventId, "edit");
  await EventPlan.updateOne({ _id: event._id, businessId: person.businessId }, { $set: { replyLink: null } });
}

// --- For the guest, who has no account ---

const closed = () => new AppError("UNAVAILABLE", { messageKey: "guests.errors.closed" });

/**
 * A guest answers, or changes an earlier answer. Through an invitation a new name comes onto the list,
 * and the guest gets an address of their own to change it later. Returns that address, or null.
 */
export async function answerInvitation(ctx: BusinessContext, token: string, name: string, reply: ReplyInput): Promise<{ token: string | null }> {
  const target = await findReplyTarget(ctx, token);
  if (!target) throw notFound();
  const { event, guest } = target;
  const facts = await eventFacts(ctx, event);
  if (replyState(facts.stage, facts.eventDate) !== "open") throw closed();
  const most = mostPeople(guest);
  if (reply.count > most) throw new AppError("VALIDATION", { messageKey: "guests.errors.most", values: { max: most } });
  if (guest) {
    await change(ctx, guest, { reply: stored(reply, "guest"), openedAt: guest.openedAt ?? new Date() });
    return { token: null };
  }
  return withTransaction(async () => {
    await lockList(event);
    if ((await scoped(EventGuest, ctx).countDocuments({ eventId: event._id })) >= MAX_GUEST_ROWS) throw closed();
    const row = newRow(ctx, event._id, { name, phone: "", group: "", invited: null }, null);
    await EventGuest.create([{ ...row, fromInvitation: true, openedAt: new Date(), reply: stored(reply, "guest") }]);
    return { token: replyToken("guest", row._id.toHexString(), row.linkNonce) };
  });
}

/** A real look at the private page (D-048). The host looking at it counts nothing. */
export async function recordReplyOpened(ctx: BusinessContext, token: string, viewer: Types.ObjectId | null): Promise<void> {
  const target = await findReplyTarget(ctx, token);
  if (!target?.guest || target.guest.openedAt || (viewer && target.guest.createdBy?.equals(viewer))) return;
  await EventGuest.updateOne({ _id: target.guest._id, openedAt: null }, { $set: { openedAt: new Date() } });
}

// --- Catering quantity (§14.6) ---

/**
 * Takes the confirmed number over: a draft gets it and a new estimate; a request that has no accepted
 * price gets it and the owner is told; after that it is a wish, which only the owner can answer with a
 * new quotation. An agreed price is never changed here. Only the host may do it.
 */
export async function takeConfirmedCount(person: Person, eventId: string, shown: number): Promise<"update_draft" | "tell_owner" | "ask_change"> {
  const { event } = await openEvent(person, eventId, "host");
  const facts = await eventFacts(person, event);
  const rows = (await scoped(EventGuest, person).find({ eventId: event._id })) as EventGuestDoc[];
  const { confirmed } = guestTotals(rows.map(toRow));
  if (confirmed !== shown) throw conflict(); // somebody answered meanwhile: look again before sending it
  const step = countStep(facts.stage, confirmed, facts.guests);
  if (step === "same" || step === "too_late") throw new AppError("ILLEGAL_TRANSITION");
  const note = `${facts.guests || "?"} → ${confirmed}`;
  if (step === "update_draft") {
    await setDraftGuests(person, eventId, confirmed);
    await logActivity(person, event._id, "guest_count_changed", String(confirmed));
    return step;
  }
  if (step === "ask_change") {
    await askForChange(person, { source: "rsvp", userId: person.userId, customerId: person.customerId }, { bookingId: facts.bookingId!, kind: "guest_count", guests: confirmed, note });
  } else {
    const emails = await withTransaction(async () => {
      const booking = await loadCase(person, facts.bookingId!, { customerId: person.customerId });
      await changeCase(person, booking, { guestCount: confirmed });
      return tellOwner(person, booking, "guestCountChanged", { name: await findPersonName(person, booking.customerId), count: String(confirmed) });
    });
    await sendQueuedEmails(person, emails);
  }
  await logActivity(person, event._id, "guest_count_changed", String(confirmed));
  return step;
}

/**
 * When the customer's personal details are removed (SEC-12): the names and phones of their guests go too.
 * Guests they wrote down for somebody else's event stay, without saying who wrote them down.
 */
export async function forgetGuests(ctx: BusinessContext, eventIds: Types.ObjectId[], userId: Types.ObjectId | null): Promise<void> {
  await EventGuest.deleteMany({ businessId: ctx.businessId, eventId: { $in: eventIds } });
  if (userId) await EventGuest.updateMany({ businessId: ctx.businessId, createdBy: userId }, { $set: { createdBy: null } }, { overwriteImmutable: true });
}