import mongoose from "mongoose";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { guestTotals, MAX_PARTY } from "@/core/guests";
import { Booking, ChangeRequest } from "@/modules/bookings/model";
import { listEventTypes, listPublicCategories } from "@/modules/catalog/queries";
import { servicePriceInput } from "@/modules/catalog/schema";
import { saveServicePrice } from "@/modules/catalog/service";
import { getSharedDesign } from "@/modules/designs/queries";
import { designForm } from "@/modules/designs/schema";
import { saveDesign } from "@/modules/designs/service";
import { EventPlan } from "@/modules/events/model";
import { getEventDraft } from "@/modules/events/queries";
import { sendPlan } from "@/modules/events/send";
import { planForBooking, saveEventPlan } from "@/modules/events/service";
import { openEvent, type Person } from "@/modules/family/access";
import { EventActivity, EventComment, FamilyMember } from "@/modules/family/model";
import { getEventMoney, getInvite, listFamilyMenus, listMembers, listMyInvites, listRemarks, listSharedWithMe, readEvent } from "@/modules/family/queries";
import { detailsForm } from "@/modules/family/schema";
import { acceptInvite, addComment, answerSuggestion, changeDetails, inviteMember, leaveEvent, removeMember, setPermission, shareBudget, shareMenuWithFamily, suggestDish } from "@/modules/family/service";
import { EventGuest } from "@/modules/guests/model";
import { getReplyPage, listGuests } from "@/modules/guests/queries";
import { addGuests, answerInvitation, checkInGuest, makeInvitationLink, recordReplyOpened, removeGuest, saveGuest, shareGuestLink, stopInvitationLink, takeConfirmedCount, writeDownReply } from "@/modules/guests/service";
import { emptyDraft } from "@/modules/menus/draft";
import { saveOwnMenu } from "@/modules/menus/service";
import { deleteCustomerAccount } from "@/modules/users/service";
import { outbox } from "../setup/auth";
import { accept, clearBookings, EVENT_DAY, newCustomer, quickQuote, sendQuotation, type TestCustomer } from "../setup/bookings";
import { forbiddenIn } from "../setup/forbidden";
import { draftMenu, plainDishes, saveInput, setTestRates } from "../setup/packages";
import { rule, serviceId, servicePrice, setupCatalogue, type TestOwner } from "../setup/pricing";

/** §14.6 and §14.11: guests answer without an account, and a family plans one event with clear rights. */
vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);

type Someone = TestCustomer & Person;
let owner: TestOwner;
let host: Someone;
let eventId: string;
let dishes: string[];
let mandap: string;
let occasion: string;
let food: string;

const person = async (name: string): Promise<Someone> => ({ ...(await newCustomer(owner)), name, locale: "en" });
const yes = (count: number, over: object = {}) => ({ attending: true, count, food: "any" as const, message: "", ...over });
const no = { attending: false, count: 0, food: "any" as const, message: "Travelling" };
const guest = (name: string, over: object = {}) => ({ name, phone: "", group: "", invited: null, ...over });
const tokenOf = (url: string) => url.split("/").at(-1)!;
const one = async (name: string) => (await listGuests(host, { _id: new mongoose.Types.ObjectId(eventId) })).find((g) => g.name === name)!;

beforeAll(async () => {
  owner = await setupCatalogue();
  await setTestRates(owner);
  dishes = await plainDishes(owner, 5);
  mandap = await serviceId("mandap");
  await saveServicePrice(owner, servicePriceInput.parse(servicePrice(mandap, { rule: rule({ type: "FIXED", price: "25000" }) })));
  occasion = (await listEventTypes(owner))[0]!.id;
  food = (await listPublicCategories(owner)).find((c) => c.illustrationKey === "catering")!.id;
});
beforeEach(async () => {
  await clearBookings();
  host = await person("Riya");
  eventId = (await saveEventPlan(host, saveInput(plan()))).id;
});

const plan = () =>
  emptyDraft({
    name: "Riya's wedding",
    eventTypeId: occasion,
    guests: 100,
    eventDate: EVENT_DAY,
    startTime: "18:00",
    endTime: "23:00",
    venue: "Rose Garden",
    place: "Salt Lake",
    catering: "open",
    categoryIds: [food],
    sections: draftMenu(dishes.slice(0, 4)),
    budget: { mode: "exact", minPaise: null, maxPaise: 30_000_000, strict: true },
    step: 10,
  });

/** Invites somebody and joins as them. */
async function join(who: Someone, permission: "view" | "comment" | "edit") {
  const { url } = await inviteMember(host, { eventId, email: who.email, permission });
  await acceptInvite(who, { token: tokenOf(url) });
  return (await FamilyMember.findOne({ eventId, userId: who.userId }).lean())!._id.toHexString();
}

describe("the guest list", () => {
  it("adds a list once: names that are there already are left out and counted", async () => {
    const list = [guest("Mitra family", { phone: "+919830012345", invited: 4 }), guest("Anik"), guest("Anik")];
    expect(await addGuests(host, eventId, list)).toEqual({ added: 2, skipped: 1 });
    expect(await addGuests(host, eventId, list)).toEqual({ added: 0, skipped: 3 });
    await expect(saveGuest(host, { eventId, id: "", version: 0, ...guest("Anik") })).rejects.toMatchObject({ code: "DUPLICATE" });
  });

  it("goes from not shared to shared, opened and answered, and never claims more", async () => {
    await addGuests(host, eventId, [guest("Mitra family", { invited: 4 })]);
    const { id } = await one("Mitra family");
    expect((await one("Mitra family")).status).toBe("not_shared");
    const url = await shareGuestLink(host, eventId, id);
    expect(await shareGuestLink(host, eventId, id)).toBe(url); // the same address can be copied again
    expect((await one("Mitra family")).status).toBe("link_shared");
    await recordReplyOpened(owner, tokenOf(url), host.userId);
    expect((await one("Mitra family")).status).toBe("link_shared"); // the host looked at it
    await recordReplyOpened(owner, tokenOf(url), null);
    expect((await one("Mitra family")).status).toBe("opened");
    await answerInvitation(owner, tokenOf(url), "", yes(3, { food: "veg", message: "Coming early" }));
    expect(await one("Mitra family")).toMatchObject({ status: "responded", reply: { attending: true, count: 3, food: "veg", message: "Coming early", by: "guest" } });
    await answerInvitation(owner, tokenOf(url), "", no);
    expect((await one("Mitra family")).reply).toMatchObject({ attending: false, count: 0 });
    const stored = JSON.stringify(await EventGuest.find().lean());
    expect(stored).not.toContain(tokenOf(url));
  });

  it("shows a guest the event and their own answer, and nothing else", async () => {
    await addGuests(host, eventId, [guest("Mitra family", { phone: "+919830012345", invited: 4 }), guest("Secret Sen")]);
    const url = await shareGuestLink(host, eventId, (await one("Mitra family")).id);
    const page = (await getReplyPage(owner, tokenOf(url)))!;
    expect(page).toMatchObject({ eventName: "Riya's wedding", eventDate: EVENT_DAY, place: "Rose Garden, Salt Lake", guest: { name: "Mitra family", reply: null }, maxPeople: 4, state: "open" });
    expect(forbiddenIn(page, { planted: ["Secret Sen", "9830012345", host.email, "300000"] })).toEqual([]);
    expect(JSON.stringify(page)).not.toMatch(/paise|budget/i);
    expect(await getReplyPage(owner, "A".repeat(43))).toBeNull();
  });

  it("takes no more people than were invited, and no answer after the event", async () => {
    await addGuests(host, eventId, [guest("Mitra family", { invited: 4 }), guest("Anik")]);
    const [mitra, anik] = [await one("Mitra family"), await one("Anik")];
    const token = tokenOf(await shareGuestLink(host, eventId, mitra.id));
    await expect(answerInvitation(owner, token, "", yes(5))).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(answerInvitation(owner, tokenOf(await shareGuestLink(host, eventId, anik.id)), "", yes(MAX_PARTY + 1))).rejects.toMatchObject({ code: "VALIDATION" });
    await EventPlan.collection.updateOne({ _id: new mongoose.Types.ObjectId(eventId) }, { $set: { "details.eventDate": "2026-01-01" } });
    await expect(answerInvitation(owner, token, "", yes(2))).rejects.toMatchObject({ code: "UNAVAILABLE" });
    expect((await getReplyPage(owner, token))!.state).toBe("over");
  });

  it("stops a private link the moment the guest is removed", async () => {
    await addGuests(host, eventId, [guest("Anik")]);
    const { id } = await one("Anik");
    const token = tokenOf(await shareGuestLink(host, eventId, id));
    await removeGuest(host, eventId, id);
    expect(await getReplyPage(owner, token)).toBeNull();
    await expect(answerInvitation(owner, token, "", yes(1))).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("lets somebody answer from the invitation, who then has a link of their own", async () => {
    const shared = await makeInvitationLink(host, eventId, false);
    expect(await makeInvitationLink(host, eventId, false)).toBe(shared);
    const { token } = await answerInvitation(owner, shared, "Uncle Bimal", yes(2));
    expect(await one("Uncle Bimal")).toMatchObject({ fromInvitation: true, reply: { count: 2 } });
    expect((await getReplyPage(owner, token))!.guest).toMatchObject({ name: "Uncle Bimal", reply: { count: 2 } });
    await answerInvitation(owner, token!, "", yes(3));
    expect((await one("Uncle Bimal")).reply!.count).toBe(3);
    await stopInvitationLink(host, eventId);
    expect(await getReplyPage(owner, shared)).toBeNull();
    expect(await getReplyPage(owner, token)).not.toBeNull();
    expect(await makeInvitationLink(host, eventId, false)).not.toBe(shared);
  });

  it("stands on an invitation card only for an event of one's own, and only while the link works", async () => {
    const card = (id = "") =>
      designForm.parse({
        id, version: 0, kind: "invitation", template: "mandap", colorSet: 0, language: "bn", photoId: "", replyEventId: eventId,
        content: { eventType: "wedding", date: "", time: "", ...Object.fromEntries(["title", "names", "secondNames", "message", "venue", "address", "hosts"].map((k) => [k, { en: "", bn: "" }])) },
      });
    const stranger = await person("Stranger");
    await expect(saveDesign(stranger, card())).rejects.toMatchObject({ code: "NOT_FOUND" });
    const token = await makeInvitationLink(host, eventId, false);
    const id = new mongoose.Types.ObjectId(await saveDesign(host, card()));
    expect(await getSharedDesign(owner, id)).toMatchObject({ design: { replyEventId: eventId, replyUrl: expect.stringMatching(new RegExp(`/bn/r/${token}$`)) } });
    await stopInvitationLink(host, eventId);
    expect(await getSharedDesign(owner, id)).toMatchObject({ design: { replyUrl: null } });
  });

  it("writes down an answer from the phone and counts who has arrived", async () => {
    await addGuests(host, eventId, [guest("Anik"), guest("Mitra family", { invited: 4 })]);
    const [anik, mitra] = [await one("Anik"), await one("Mitra family")];
    await writeDownReply(host, eventId, mitra.id, yes(4, { food: "nonveg" }));
    await writeDownReply(host, eventId, anik.id, no);
    await checkInGuest(host, eventId, mitra.id, 3);
    const totals = guestTotals(await listGuests(host, { _id: new mongoose.Types.ObjectId(eventId) }));
    expect(totals).toMatchObject({ rows: 2, invited: 5, confirmed: 4, declined: 1, waiting: 0, checkedIn: 3, food: { nonveg: 4 } });
    expect((await one("Mitra family")).reply!.by).toBe("host");
    await writeDownReply(host, eventId, anik.id, null);
    expect((await one("Anik")).reply).toBeNull();
  });
});

describe("the confirmed number", () => {
  const confirm = async (count: number) => {
    await addGuests(host, eventId, [guest("Everyone", { invited: 500 })]);
    await writeDownReply(host, eventId, (await one("Everyone")).id, yes(count));
  };

  it("goes into a draft with a new estimate", async () => {
    const before = (await getEventDraft(host, eventId))!;
    await confirm(140);
    await expect(takeConfirmedCount(host, eventId, 139)).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await takeConfirmedCount(host, eventId, 140)).toBe("update_draft");
    const after = (await getEventDraft(host, eventId))!;
    expect(after.draft.guests).toBe(140);
    expect(after.price!.totalPaise!).toBeGreaterThan(before.price!.totalPaise!);
    await expect(takeConfirmedCount(host, eventId, 140)).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
  });

  it("goes to the owner while there is no accepted price", async () => {
    const saved = (await getEventDraft(host, eventId))!;
    const { bookingId } = await sendPlan(host, { id: eventId, version: saved.version, shown: saved.price && { status: saved.price.status, totalPaise: saved.price.totalPaise }, locale: "en" });
    await confirm(140);
    expect(await takeConfirmedCount(host, eventId, 140)).toBe("tell_owner");
    expect((await Booking.findById(bookingId).lean())!.guestCount).toBe(140);
  });

  it("is only a wish after a price was agreed: neither the price nor the booking changes", async () => {
    const bookingId = await quickQuote(host);
    await accept(host, await sendQuotation(owner, bookingId, mandap));
    eventId = await planForBooking(host, bookingId);
    expect(await planForBooking(host, bookingId)).toBe(eventId);
    const before = (await Booking.findById(bookingId).lean())!;
    expect(before.agreedPricePaise).toBe(2_500_000);
    await confirm(140);
    expect(await takeConfirmedCount(host, eventId, 140)).toBe("ask_change");
    const after = (await Booking.findById(bookingId).lean())!;
    expect(after).toMatchObject({ agreedPricePaise: before.agreedPricePaise, guestCount: before.guestCount });
    expect(await ChangeRequest.find({ bookingId }).lean()).toMatchObject([{ kind: "guest_count", source: "rsvp" }]);
  });
});

describe("planning with the family", () => {
  it("opens an event only for its host and the people who joined", async () => {
    const [aunt, stranger] = [await person("Aunt"), await person("Stranger")];
    await expect(openEvent(aunt, eventId, "view")).rejects.toMatchObject({ code: "NOT_FOUND" });
    const { url } = await inviteMember(host, { eventId, email: aunt.email, permission: "view" });
    expect(outbox.at(-1)).toMatchObject({ to: aunt.email });
    expect(outbox.at(-1)!.text).toContain(url);
    expect((await getInvite(owner, tokenOf(url)))!.sentTo).not.toContain(aunt.email);
    await expect(acceptInvite(stranger, { token: tokenOf(url) })).rejects.toMatchObject({ code: "FORBIDDEN" });
    const [waiting] = await listMyInvites(aunt);
    await expect(acceptInvite(stranger, { id: waiting!.id })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await acceptInvite(aunt, { id: waiting!.id })).toBe(eventId);
    expect((await openEvent(aunt, eventId, "view")).level).toBe("view");
    expect(await listSharedWithMe(aunt)).toMatchObject([{ id: eventId, name: "Riya's wedding" }]);
    await expect(openEvent(stranger, eventId, "view")).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(JSON.stringify(await FamilyMember.find().lean())).not.toContain(tokenOf(url));
  });

  it("refuses every change from somebody who may only look, by direct calls to the server", async () => {
    const aunt = await person("Aunt");
    await join(aunt, "view");
    await addGuests(host, eventId, [guest("Anik")]);
    const { id } = await one("Anik");
    const details = detailsForm.parse({ eventId, name: "Mine", eventDate: "", startTime: "", endTime: "", venue: "", place: "", guests: "5", notes: "" });
    const attempts = [
      () => addGuests(aunt, eventId, [guest("Extra")]),
      () => saveGuest(aunt, { eventId, id, version: 0, ...guest("Changed") }),
      () => removeGuest(aunt, eventId, id),
      () => shareGuestLink(aunt, eventId, id),
      () => writeDownReply(aunt, eventId, id, yes(1)),
      () => checkInGuest(aunt, eventId, id, 1),
      () => makeInvitationLink(aunt, eventId, true),
      () => stopInvitationLink(aunt, eventId),
      () => takeConfirmedCount(aunt, eventId, 1),
      () => addComment(aunt, eventId, "Hello"),
      () => suggestDish(aunt, eventId, dishes[4]!, ""),
      () => changeDetails(aunt, details),
      () => inviteMember(aunt, { eventId, email: "x@example.com", permission: "edit" }),
      () => shareBudget(aunt, eventId, true),
    ];
    for (const attempt of attempts) await expect(attempt(), String(attempt)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(await listGuests(host, { _id: new mongoose.Types.ObjectId(eventId) })).toMatchObject([{ name: "Anik", status: "not_shared" }]);
  });

  it("keeps the host's own decisions with the host, even from somebody who may edit", async () => {
    const brother = await person("Brother");
    const id = await join(brother, "edit");
    await addGuests(brother, eventId, [guest("Extra")]);
    const { version, draft } = (await getEventDraft(host, eventId))!;
    await expect(setPermission(brother, eventId, id, "view")).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(removeMember(brother, eventId, id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(saveEventPlan(brother, saveInput(draft, { id: eventId, version }))).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(sendPlan(brother, { id: eventId, version, shown: null, locale: "en" })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("changes the details of a draft without touching services or budget", async () => {
    const brother = await person("Brother");
    await join(brother, "edit");
    await changeDetails(brother, detailsForm.parse({ eventId, name: "Riya & Som", eventDate: EVENT_DAY, startTime: "17:00", endTime: "22:00", venue: "", place: "Howrah", guests: "120", notes: "Ramp please" }));
    const { draft } = (await getEventDraft(host, eventId))!;
    expect(draft).toMatchObject({ name: "Riya & Som", place: "Howrah", guests: 120, notes: "Ramp please", budget: plan().budget });
    expect(draft.sections).toEqual(plan().sections);
  });

  it("shows money only while the host shares the budget, and never the email of others", async () => {
    const aunt = await person("Aunt");
    await join(aunt, "view");
    const look = async () => readEvent(aunt, eventId);
    expect(await getEventMoney(aunt, await look())).toBeNull();
    await shareBudget(host, eventId, true);
    expect(await getEventMoney(aunt, await look())).toMatchObject({ budgetPaise: 30_000_000, agreedPaise: null });
    await shareBudget(host, eventId, false);
    expect(await getEventMoney(aunt, await look())).toBeNull();
    const members = await listMembers(aunt, await look());
    expect(members).toMatchObject([{ name: "Aunt", email: null, me: true }]);
  });

  it("puts an accepted suggestion on the menu of a draft, once", async () => {
    const aunt = await person("Aunt");
    await join(aunt, "comment");
    await suggestDish(aunt, eventId, dishes[4]!, "Everyone loves it");
    await expect(suggestDish(aunt, eventId, dishes[4]!, "")).rejects.toMatchObject({ code: "DUPLICATE" });
    const [remark] = await listRemarks(host, (await openEvent(host, eventId, "view")).event);
    await expect(answerSuggestion(aunt, eventId, remark!.id, true)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(await answerSuggestion(host, eventId, remark!.id, true)).toEqual({ onMenu: true });
    await expect(answerSuggestion(host, eventId, remark!.id, false)).rejects.toMatchObject({ code: "NOT_FOUND" });
    const { draft } = (await getEventDraft(host, eventId))!;
    expect(draft.sections.flatMap((s) => s.slots.flatMap((x) => x.options.map((o) => o.menuItemId))).sort()).toEqual([...dishes].sort());
  });

  it("shows only menus of the host, and only while they are shared", async () => {
    const aunt = await person("Aunt");
    await join(aunt, "view");
    const menuOf = async (who: TestCustomer) => (await saveOwnMenu(who, saveInput(emptyDraft({ name: "Lunch", guests: 50, sections: draftMenu(dishes) })))).id;
    const mine = await menuOf(host);
    await expect(shareMenuWithFamily(host, eventId, await menuOf(aunt), true)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await shareMenuWithFamily(host, eventId, mine, true);
    const shown = async () => listFamilyMenus(aunt, (await openEvent(aunt, eventId, "view")).event);
    expect(await shown()).toMatchObject([{ id: mine, menu: { name: "Lunch" } }]);
    await shareMenuWithFamily(host, eventId, mine, false);
    expect(await shown()).toEqual([]);
  });

  it("ends at once for somebody who was removed or left, and the old link does not bring them back", async () => {
    const [aunt, uncle] = [await person("Aunt"), await person("Uncle")];
    const { url } = await inviteMember(host, { eventId, email: aunt.email, permission: "edit" });
    await acceptInvite(aunt, { token: tokenOf(url) });
    await removeMember(host, eventId, (await FamilyMember.findOne({ userId: aunt.userId }).lean())!._id.toHexString());
    await expect(openEvent(aunt, eventId, "view")).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(acceptInvite(aunt, { token: tokenOf(url) })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await join(uncle, "comment");
    await leaveEvent(uncle, eventId);
    await expect(openEvent(uncle, eventId, "view")).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(leaveEvent(host, eventId)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect((await EventActivity.find({ eventId }).sort({ at: 1 }).lean()).map((a) => a.kind)).toEqual(["joined", "removed", "joined", "left"]);
  });
});

it("forgets guests, family and names with the account", async () => {
  const aunt = await person("Aunt Gone");
  await setPermission(host, eventId, await join(aunt, "view"), "edit");
  await addComment(aunt, eventId, "Private remark");
  await addGuests(aunt, eventId, [guest("Added by aunt")]);
  await inviteMember(aunt, { eventId: (await saveEventPlan(aunt, saveInput(plan()))).id, email: host.email, permission: "view" });
  await addGuests(host, eventId, [guest("Stays")]);
  const other = await person("Other");
  const otherEvent = (await saveEventPlan(other, saveInput(plan()))).id;
  await inviteMember(other, { eventId: otherEvent, email: aunt.email, permission: "view" });

  await deleteCustomerAccount(owner, aunt.customerId);
  const left = JSON.stringify([await FamilyMember.find().lean(), await EventComment.find().lean(), await EventActivity.find().lean(), await EventGuest.find().lean()]);
  for (const trace of ["Aunt Gone", "Private remark", aunt.email, aunt.userId.toHexString()]) expect(left).not.toContain(trace);
  expect(await one("Stays")).toBeDefined();

  await deleteCustomerAccount(owner, host.customerId);
  expect(await EventGuest.countDocuments({ eventId })).toBe(0);
  expect(await EventComment.countDocuments({ eventId })).toBe(0);
});
