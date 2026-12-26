import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, toLocalDate } from "@/core/dates";
import { DEFAULT_TIMELINE } from "@/core/planning";
import { Settings } from "@/modules/business/model";
import { servicePriceInput } from "@/modules/catalog/schema";
import { saveServicePrice } from "@/modules/catalog/service";
import { EventPlan } from "@/modules/events/model";
import { planForBooking, saveEventPlan } from "@/modules/events/service";
import type { Person } from "@/modules/family/access";
import { FamilyMember } from "@/modules/family/model";
import { readEvent } from "@/modules/family/queries";
import { acceptInvite, inviteMember, removeMember, setPermission, shareBudget } from "@/modules/family/service";
import { emptyDraft } from "@/modules/menus/draft";
import { Notification } from "@/modules/notifications/model";
import { voidPayment } from "@/modules/payments/service";
import { Payment } from "@/modules/payments/model";
import { EventTask } from "@/modules/tasks/model";
import { getTimeline, getTimelineSettings } from "@/modules/tasks/queries";
import { type TaskRef, timelineForm } from "@/modules/tasks/schema";
import { assignTask, removeTask, saveTask, saveTimeline, setTaskDone } from "@/modules/tasks/service";
import { deleteCustomerAccount } from "@/modules/users/service";
import { accept, clearBookings, EVENT_DAY, newCustomer, pay, quickQuote, sendQuotation, type TestCustomer } from "../setup/bookings";
import { forbiddenIn } from "../setup/forbidden";
import { saveInput } from "../setup/packages";
import { rule, serviceId, servicePrice, setupCatalogue, type TestOwner } from "../setup/pricing";

/** §14.7: steps counted back from the event, tasks of the family, and steps that follow the booking. */
vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);

type Someone = TestCustomer & Person;
let owner: TestOwner;
let host: Someone;
let eventId: string;
let mandap: string;

const person = async (name: string): Promise<Someone> => ({ ...(await newCustomer(owner)), name, locale: "en" });
const timeline = async (who: Someone, id = eventId) => getTimeline(who, await readEvent(who, id));
const find = async (who: Someone, title: string, id = eventId) => (await timeline(who, id)).tasks.find((x) => x.title.en === title);
const titleOf = (key: string) => DEFAULT_TIMELINE.find((s) => s.key === key)!.title.en;
const step = (key: string, id = eventId): TaskRef => ({ eventId: id, task: { step: key } });
const task = (title: string, over: object = {}) => ({ eventId, id: "", title, due: null, assignee: null, ...over });

async function join(who: Someone, permission: "view" | "comment" | "edit") {
  const { url } = await inviteMember(host, { eventId, email: who.email, permission });
  await acceptInvite(who, { token: url.split("/").at(-1)! });
  return (await FamilyMember.findOne({ eventId, userId: who.userId }).lean())!._id.toHexString();
}

beforeAll(async () => {
  owner = await setupCatalogue();
  mandap = await serviceId("mandap");
  await saveServicePrice(owner, servicePriceInput.parse(servicePrice(mandap, { rule: rule({ type: "FIXED", price: "25000" }) })));
});
beforeEach(async () => {
  await clearBookings();
  await Settings.updateOne({ businessId: owner.businessId }, { $set: { defaultTimeline: [] } });
  host = await person("Riya");
  eventId = (await saveEventPlan(host, saveInput(emptyDraft({ name: "Riya's wedding", guests: 100, eventDate: EVENT_DAY, step: 1 })))).id;
});

describe("the list", () => {
  it("counts the steps back from the event, and follows a new date", async () => {
    expect(await find(host, titleOf("catering"))).toMatchObject({ due: addDays(EVENT_DAY, -14), done: false, auto: false, mayTick: true });
    const later = addDays(EVENT_DAY, 30);
    await EventPlan.updateOne({ _id: eventId }, { $set: { "details.eventDate": later } });
    expect((await find(host, titleOf("catering")))!.due).toBe(addDays(later, -14));
    expect((await find(host, titleOf("request")))).toMatchObject({ auto: true, mayTick: false });
  });

  it("the owner's own list takes its place, and keeps what was ticked", async () => {
    await setTaskDone(host, step("catering"), true);
    const settings = await getTimelineSettings(owner);
    const steps = [...settings.steps.filter((s) => s.key === "catering").map((s) => ({ ...s, en: "Taste the menu", daysBefore: "20" })), { key: "", en: "Print the invitations", bn: "", daysBefore: "40", autoRule: "" as const }];
    await saveTimeline(owner, timelineForm.parse({ steps, version: settings.version }));
    const { tasks } = await timeline(host);
    expect(tasks.map((x) => [x.title.en, x.done])).toEqual([["Print the invitations", false], ["Taste the menu", true]]);
    await expect(saveTimeline(owner, timelineForm.parse({ steps, version: settings.version }))).rejects.toMatchObject({ code: "CONFLICT" });
    expect(timelineForm.safeParse({ steps: [], version: 0 }).success).toBe(false);
  });
});

describe("tasks and family", () => {
  it("adds, changes and removes a task; a step of the list cannot be removed", async () => {
    await saveTask(host, task("Order sweets", { due: addDays(toLocalDate(), 3) }));
    const { id } = (await find(host, "Order sweets"))!.ref as { id: string };
    await saveTask(host, task("Order the sweets", { id }));
    expect(await find(host, "Order the sweets")).toMatchObject({ due: null });
    await setTaskDone(host, { eventId, task: { id } }, true);
    expect(await find(host, "Order the sweets")).toMatchObject({ done: true, doneBy: "Riya" });
    await removeTask(host, eventId, id);
    expect(await find(host, "Order the sweets")).toBeUndefined();
    await setTaskDone(host, step("day"), true);
    const row = (await EventTask.findOne({ eventId, stepKey: "day" }).lean())!;
    await expect(removeTask(host, eventId, row._id.toHexString())).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("whoever is asked ticks that task and no other; whoever may only look ticks nothing", async () => {
    const [aunt, uncle, stranger] = [await person("Aunt"), await person("Uncle"), await person("Stranger")];
    const auntId = await join(aunt, "comment");
    const uncleId = await join(uncle, "view");
    await assignTask(host, step("decoration"), auntId);
    expect(await Notification.countDocuments({ recipientUserId: aunt.userId, type: "taskAssigned" })).toBe(1);
    expect(await find(aunt, titleOf("decoration"))).toMatchObject({ mine: true, mayTick: true });
    expect(await find(aunt, titleOf("catering"))).toMatchObject({ mine: false, mayTick: false });
    await setTaskDone(aunt, step("decoration"), true);
    expect(await find(host, titleOf("decoration"))).toMatchObject({ done: true, doneBy: "Aunt" });

    await expect(setTaskDone(aunt, step("catering"), true)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(assignTask(aunt, step("catering"), auntId)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(saveTask(aunt, task("Mine"))).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(setTaskDone(uncle, step("catering"), true)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(assignTask(host, step("catering"), uncleId)).rejects.toMatchObject({ code: "VALIDATION" });
    for (const act of [() => setTaskDone(stranger, step("catering"), true), () => saveTask(stranger, task("Mine")), () => assignTask(stranger, step("catering"), null)]) {
      await expect(act()).rejects.toMatchObject({ code: "NOT_FOUND" });
    }
  });

  it("gives tasks back when somebody is removed or may only look", async () => {
    const aunt = await person("Aunt");
    const id = await join(aunt, "comment");
    await assignTask(host, step("decoration"), id);
    await setPermission(host, eventId, id, "view");
    expect((await find(host, titleOf("decoration")))!.assignee).toBeNull();
    await setPermission(host, eventId, id, "edit");
    await assignTask(host, step("decoration"), id);
    await removeMember(host, eventId, id);
    expect((await EventTask.findOne({ eventId, stepKey: "decoration" }).lean())!.assigneeId).toBeNull();
  });

  it("forgets the name of somebody whose account is deleted, and the tasks of their own events", async () => {
    const aunt = await person("Aunt");
    await join(aunt, "edit");
    await setTaskDone(aunt, step("decoration"), true);
    await deleteCustomerAccount(owner, aunt.customerId);
    expect(await EventTask.findOne({ eventId, stepKey: "decoration" }).lean()).toMatchObject({ done: true, doneBy: null, doneByName: "", createdBy: null });
    await deleteCustomerAccount(owner, host.customerId);
    expect(await EventTask.countDocuments({ eventId })).toBe(0);
  });
});

describe("steps that follow the booking (TL-04)", () => {
  it("complete themselves and open again when a payment is voided; nobody can tick them", async () => {
    const bookingId = await quickQuote(host);
    const id = await planForBooking(host, bookingId);
    const state = async () => Object.fromEntries((await timeline(host, id)).tasks.filter((x) => x.auto).map((x) => [(x.ref as { step: string }).step, x.done]));
    expect(await state()).toEqual({ request: true, booking: false, advance: false, vendors: false, final: false });
    await expect(setTaskDone(host, step("final", id), true)).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
    await accept(host, await sendQuotation(owner, bookingId, mandap));
    expect(await state()).toMatchObject({ booking: true, advance: false, final: false });
    await pay(owner, bookingId, "25000", { kind: "final" });
    expect(await state()).toMatchObject({ advance: true, final: true });
    const payment = (await Payment.findOne({ bookingId }).lean())!;
    await voidPayment(owner, { id: payment._id.toHexString(), reason: "Entered twice" });
    expect((await state()).final).toBe(false);
    expect(forbiddenIn(await timeline(host, id))).toEqual([]);
  });

  it("payment steps are for the family only while the budget is shared", async () => {
    const aunt = await person("Aunt");
    await join(aunt, "edit");
    const keys = async () => (await timeline(aunt)).tasks.map((x) => (x.ref as { step: string }).step);
    expect(await keys()).not.toContain("final");
    expect(await keys()).not.toContain("advance");
    await shareBudget(host, eventId, true);
    expect(await keys()).toEqual(expect.arrayContaining(["advance", "final"]));
  });
});
