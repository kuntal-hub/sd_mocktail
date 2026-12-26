import { Types } from "mongoose";
import { AppError, notFound } from "@/core/errors";
import { allows, type FamilyPermission, MAX_FAMILY } from "@/core/family";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { getEnv } from "@/lib/env";
import type { Locale } from "@/lib/i18n/routing";
import { cleanText } from "@/lib/sanitize";
import { findCustomerUser } from "@/modules/customers/queries";
import { eventFacts } from "@/modules/events/facts";
import { EventPlan, type EventPlanDoc } from "@/modules/events/model";
import { addDraftDish, setDraftDetails } from "@/modules/events/service";
import { listPublicDishes } from "@/modules/food/queries";
import { SavedMenu } from "@/modules/menus/model";
import { notify, sendAccountEmail, sendQueuedEmails } from "@/modules/notifications/service";
import type { NotificationType } from "@/core/notifications";
import { hashShareToken, newShareToken } from "@/modules/shares/token";
import { forgetGuests } from "@/modules/guests/service";
import { forgetTasks, releaseTasks } from "@/modules/tasks/release";
import { openEvent, type Person } from "./access";
import { logActivity } from "./activity";
import { INVITE_DAYS, MAX_COMMENTS } from "./constants";
import { EventActivity, EventComment, type EventCommentDoc, FamilyMember, type FamilyMemberDoc } from "./model";
import type { DetailsInput } from "./schema";

/* Planning together (§14.11). Every function opens the event for the person who asks; none trusts the screen. */

type Named = Person & { email: string };
const DAY_MS = 24 * 60 * 60 * 1000;

/** What the event is called in a message, in the reader's language. */
export async function eventLabel(ctx: BusinessContext, event: EventPlanDoc): Promise<(locale: Locale) => string> {
  const { name, eventType } = await eventFacts(ctx, event);
  return (locale) => name || eventType?.[locale] || (locale === "bn" ? "অনুষ্ঠান" : "Our event");
}

/**
 * Invites somebody by email. They join by signing in with that address, so a message that was passed on
 * opens nothing. Inviting the same address again sends a new address and ends the old one.
 */
export async function inviteMember(host: Named, input: { eventId: string; email: string; permission: FamilyPermission }): Promise<{ url: string }> {
  const { event } = await openEvent(host, input.eventId, "host");
  if (input.email === host.email.toLowerCase()) throw new AppError("VALIDATION", { fieldErrors: { email: "validation.invalid" }, messageKey: "family.errors.self" });
  const token = newShareToken();
  await withTransaction(async () => {
    // The event is written too, so two invitations at once cannot pass the limit together.
    await EventPlan.updateOne({ _id: event._id }, { $set: { guestsChangedAt: new Date() } });
    const rows = await scoped(FamilyMember, host).find({ eventId: event._id });
    const before = rows.find((m) => m.inviteEmail === input.email);
    if (before?.status === "active") throw new AppError("DUPLICATE", { messageKey: "family.errors.already" });
    if (rows.filter((m) => m.status !== "removed" && m !== before).length >= MAX_FAMILY) {
      throw new AppError("QUOTA_EXCEEDED", { messageKey: "family.errors.full", values: { max: MAX_FAMILY } });
    }
    const values = {
      permission: input.permission,
      status: "invited" as const,
      tokenHash: hashShareToken(token),
      expiresAt: new Date(Date.now() + INVITE_DAYS * DAY_MS),
      userId: null,
      name: "",
      acceptedAt: null,
      removedAt: null,
    };
    if (before) await FamilyMember.updateOne({ _id: before._id }, { $set: values, $inc: { version: 1 } });
    else await FamilyMember.create([{ ...values, eventId: event._id, inviteEmail: input.email, businessId: host.businessId, createdBy: host.userId }]);
  });
  const url = `${getEnv().appUrl}/${host.locale}/invite/${token}`;
  const label = await eventLabel(host, event);
  await sendAccountEmail(host, {
    type: "familyInvite",
    to: input.email,
    locale: host.locale,
    values: { inviter: host.name, event: label(host.locale), days: String(INVITE_DAYS) },
    url,
  });
  return { url };
}

/** Joins the event. The address of the invitation and the address of the account must be the same. */
export async function acceptInvite(person: Named, by: { token: string } | { id: string }): Promise<string> {
  const { eventId, emails } = await withTransaction(async () => {
    const invite = await scoped(FamilyMember, person).findOne("token" in by ? { tokenHash: hashShareToken(by.token) } : { _id: by.id, inviteEmail: person.email.toLowerCase() });
    if (!invite) throw notFound();
    if (invite.inviteEmail !== person.email.toLowerCase()) throw new AppError("FORBIDDEN", { messageKey: "family.errors.otherAddress" });
    const event = await scoped(EventPlan, person).findOne({ _id: invite.eventId, status: { $ne: "archived" } });
    if (!event) throw notFound();
    if (invite.status === "active" && invite.userId?.equals(person.userId)) return { eventId: event._id, emails: [] }; // a second tap
    if (invite.status !== "invited" || invite.expiresAt.getTime() <= Date.now() || event.customerId.equals(person.customerId)) throw notFound();
    await FamilyMember.updateOne(
      { _id: invite._id, status: "invited" },
      { $set: { status: "active", userId: person.userId, name: person.name, acceptedAt: new Date() }, $inc: { version: 1 } },
    );
    await logActivity(person, event._id, "joined");
    return { eventId: event._id, emails: await tellHost(person, event, "familyJoined", { name: person.name }) };
  });
  await sendQueuedEmails(person, emails);
  return eventId.toHexString();
}

async function tellHost(ctx: BusinessContext, event: EventPlanDoc, type: NotificationType, params: Record<string, string>): Promise<Types.ObjectId[]> {
  const host = await findCustomerUser(ctx, event.customerId);
  return host ? tell(ctx, host, event, type, params) : [];
}
async function tell(ctx: BusinessContext, to: Types.ObjectId, event: EventPlanDoc, type: NotificationType, params: Record<string, string>) {
  const label = await eventLabel(ctx, event);
  return notify(ctx, type, { to, params: (locale) => ({ ...params, event: label(locale) }), link: `/account/events/${event._id.toHexString()}/family` });
}

async function memberOf(ctx: BusinessContext, event: EventPlanDoc, id: string): Promise<FamilyMemberDoc> {
  const row = await scoped(FamilyMember, ctx).findOne({ _id: id, eventId: event._id, status: { $ne: "removed" } });
  if (!row) throw notFound();
  return row as FamilyMemberDoc;
}

export async function setPermission(host: Person, eventId: string, id: string, permission: FamilyPermission): Promise<void> {
  const { event } = await openEvent(host, eventId, "host");
  await withTransaction(async () => {
    const member = await memberOf(host, event, id);
    await FamilyMember.updateOne({ _id: member._id }, { $set: { permission }, $inc: { version: 1 } });
    if (!allows(permission, "comment")) await releaseTasks(host, member._id);
    if (member.status === "active") await logActivity(host, event._id, "permission_changed", member.name);
  });
}

/** Works from the next click on: every page and action asks again (§14.11). */
export async function removeMember(host: Person, eventId: string, id: string): Promise<void> {
  const { event } = await openEvent(host, eventId, "host");
  await withTransaction(async () => {
    const member = await memberOf(host, event, id);
    await endMembership(host, member);
    if (member.status === "active") await logActivity(host, event._id, "removed", member.name);
  });
}

export async function leaveEvent(person: Person, eventId: string): Promise<void> {
  const { event, level } = await openEvent(person, eventId, "view");
  if (level === "host") throw new AppError("FORBIDDEN");
  await withTransaction(async () => {
    const member = await scoped(FamilyMember, person).findOne({ eventId: event._id, userId: person.userId, status: "active" });
    if (!member) throw notFound();
    await endMembership(person, member as FamilyMemberDoc);
    await logActivity(person, event._id, "left");
  });
}

/** Tasks go back to nobody, so none is left with a person who cannot see it. */
async function endMembership(ctx: BusinessContext, member: FamilyMemberDoc): Promise<void> {
  await FamilyMember.updateOne({ _id: member._id, businessId: ctx.businessId }, { $set: { status: "removed", removedAt: new Date() }, $inc: { version: 1 } });
  await releaseTasks(ctx, member._id);
}

export async function shareBudget(host: Person, eventId: string, shared: boolean): Promise<void> {
  const { event } = await openEvent(host, eventId, "host");
  if (event.sharedBudget === shared) return;
  await withTransaction(async () => {
    await EventPlan.updateOne({ _id: event._id, businessId: host.businessId }, { $set: { sharedBudget: shared } });
    await logActivity(host, event._id, shared ? "budget_shared" : "budget_hidden");
  });
}

/** Shows one of the host's saved menus to the family, or takes it back (MB-07). */
export async function shareMenuWithFamily(host: Person, eventId: string, menuId: string, shared: boolean): Promise<void> {
  const { event } = await openEvent(host, eventId, "host");
  const menu = await scoped(SavedMenu, host).findOne({ _id: menuId, customerId: host.customerId });
  if (!menu) throw notFound();
  const change = shared ? { $addToSet: { sharedMenuIds: menu._id } } : { $pull: { sharedMenuIds: menu._id } };
  await withTransaction(async () => {
    const done = await EventPlan.updateOne({ _id: event._id, businessId: host.businessId, sharedMenuIds: shared ? { $ne: menu._id } : menu._id }, change);
    if (done.modifiedCount > 0) await logActivity(host, event._id, shared ? "menu_shared" : "menu_unshared", menu.name);
  });
}

// --- Comments and dishes somebody would like ---

async function addRemark(person: Person, event: EventPlanDoc, values: Pick<EventCommentDoc, "kind" | "body"> & { menuItemId?: Types.ObjectId }): Promise<void> {
  if ((await scoped(EventComment, person).countDocuments({ eventId: event._id })) >= MAX_COMMENTS) throw new AppError("QUOTA_EXCEEDED");
  await EventComment.create([
    {
      ...values,
      suggestionStatus: values.kind === "menu_suggestion" ? "pending" : null,
      eventId: event._id,
      authorUserId: person.userId,
      authorName: person.name,
      businessId: person.businessId,
      createdBy: person.userId,
    },
  ]);
}

export async function addComment(person: Person, eventId: string, body: string): Promise<void> {
  const { event } = await openEvent(person, eventId, "comment");
  const text = cleanText(body, { multiline: true, maxLength: 1000 });
  if (!text) throw new AppError("VALIDATION", { fieldErrors: { body: "validation.required" } });
  await withTransaction(async () => {
    await addRemark(person, event, { kind: "comment", body: text });
    await logActivity(person, event._id, "commented");
  });
}

/** Their own remark, or any remark for the host. */
export async function removeComment(person: Person, eventId: string, id: string): Promise<void> {
  const { event, level } = await openEvent(person, eventId, "comment");
  const mine = level === "host" ? {} : { authorUserId: person.userId };
  const done = await EventComment.updateOne({ _id: id, eventId: event._id, businessId: person.businessId, archivedAt: null, ...mine }, { $set: { archivedAt: new Date() }, $inc: { version: 1 } });
  if (done.matchedCount === 0) throw notFound();
}

export async function suggestDish(person: Person, eventId: string, menuItemId: string, body: string): Promise<void> {
  const { event, level } = await openEvent(person, eventId, "comment");
  const dish = (await listPublicDishes(person)).dishes.find((d) => d.id === menuItemId);
  if (!dish) throw new AppError("VALIDATION", { fieldErrors: { menuItemId: "validation.chooseOne" } });
  const emails = await withTransaction(async () => {
    if (await scoped(EventComment, person).exists({ eventId: event._id, menuItemId, suggestionStatus: "pending" })) {
      throw new AppError("DUPLICATE", { messageKey: "family.errors.alreadySuggested" });
    }
    await addRemark(person, event, { kind: "menu_suggestion", body: cleanText(body, { maxLength: 300 }), menuItemId: new Types.ObjectId(menuItemId) });
    await logActivity(person, event._id, "suggested", dish.name.en);
    return level === "host" ? [] : tellHost(person, event, "dishSuggested", { name: person.name, dish: dish.name.en });
  });
  await sendQueuedEmails(person, emails);
}

/**
 * Accepting puts the dish on the menu of a plan that was not sent yet, with a new estimate. After that
 * the menu belongs to the quotation, so the suggestion is only marked and the host asks for a change.
 */
export async function answerSuggestion(person: Person, eventId: string, id: string, accept: boolean): Promise<{ onMenu: boolean }> {
  const { event } = await openEvent(person, eventId, "edit");
  const { emails, onMenu } = await withTransaction(async () => {
    const row = await EventComment.findOneAndUpdate(
      { _id: id, eventId: event._id, businessId: person.businessId, suggestionStatus: "pending", archivedAt: null },
      { $set: { suggestionStatus: accept ? "accepted" : "declined" }, $inc: { version: 1 } },
    ).lean<EventCommentDoc>();
    if (!row?.menuItemId) throw notFound();
    const dish = (await listPublicDishes(person)).dishes.find((d) => d.id === row.menuItemId!.toHexString());
    const added = accept && dish !== undefined && event.status === "draft" && (await addDraftDish(asHost(person, event), eventId, dish.id));
    await logActivity(person, event._id, accept ? "suggestion_accepted" : "suggestion_declined", dish?.name.en);
    const told =
      row.authorUserId && !row.authorUserId.equals(person.userId)
        ? await tell(person, row.authorUserId, event, accept ? "suggestionAccepted" : "suggestionDeclined", { dish: dish?.name.en ?? "" })
        : [];
    return { emails: told, onMenu: added };
  });
  await sendQueuedEmails(person, emails);
  return { onMenu };
}

/** The drafts belong to the host's customer record; the person who changes them stays the one who is signed in. */
const asHost = (person: Person, event: EventPlanDoc) => ({ businessId: person.businessId, customerId: event.customerId, userId: person.userId });

/** Date, place, guests and wishes of a plan that was not sent yet. Nothing about services, prices or budget. */
export async function changeDetails(person: Person, input: DetailsInput): Promise<void> {
  const { event } = await openEvent(person, input.eventId, "edit");
  if (event.status !== "draft") throw new AppError("ILLEGAL_TRANSITION");
  await withTransaction(async () => {
    await setDraftDetails(asHost(person, event), input.eventId, input);
    await logActivity(person, event._id, "details_changed");
  });
}

/**
 * When a customer's personal details are removed (SEC-12). Their own events lose every guest, member,
 * remark and history line; in other people's events their name goes, and they are a member no more.
 * Works inside the caller's transaction, before their plans are deleted.
 */
export async function forgetEventPeople(ctx: BusinessContext, customerId: Types.ObjectId, login: { userId: Types.ObjectId; email: string } | null): Promise<void> {
  const mine = (await EventPlan.find({ businessId: ctx.businessId, customerId }, { _id: 1 }).lean()).map((e) => e._id);
  const inMine = { businessId: ctx.businessId, eventId: { $in: mine } };
  await forgetGuests(ctx, mine, login?.userId ?? null);
  await forgetTasks(ctx, mine, login?.userId ?? null);
  await FamilyMember.deleteMany(inMine);
  await EventComment.deleteMany(inMine);
  await EventActivity.deleteMany(inMine);
  if (!login) return;
  const { userId } = login;
  const theirs = { businessId: ctx.businessId, $or: [{ userId }, { inviteEmail: login.email.toLowerCase() }] };
  for (const { eventId, name } of await FamilyMember.find(theirs, { eventId: 1, name: 1 }).lean()) {
    // Lines such as "Riya removed Aunt" name them too.
    if (name) await EventActivity.updateMany({ businessId: ctx.businessId, eventId, kind: { $in: ["removed", "permission_changed"] }, about: name }, { $set: { about: "-" } });
  }
  await FamilyMember.deleteMany(theirs);
  await EventComment.updateMany(
    { businessId: ctx.businessId, authorUserId: userId },
    { $set: { authorUserId: null, createdBy: null, authorName: "-", body: "" }, $inc: { version: 1 } },
    { overwriteImmutable: true },
  );
  await EventActivity.updateMany({ businessId: ctx.businessId, actorUserId: userId }, { $set: { actorUserId: null, actorName: "-" } });
}