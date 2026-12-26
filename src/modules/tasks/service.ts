import { randomBytes } from "node:crypto";
import type { Types } from "mongoose";
import { AppError, conflict, notFound } from "@/core/errors";
import { allows } from "@/core/family";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { cleanText } from "@/lib/sanitize";
import { Settings } from "@/modules/business/model";
import { eventFacts } from "@/modules/events/facts";
import { EventPlan, type EventPlanDoc } from "@/modules/events/model";
import { openEvent, type Person } from "@/modules/family/access";
import { logActivity } from "@/modules/family/activity";
import { FamilyMember } from "@/modules/family/model";
import { eventLabel } from "@/modules/family/service";
import { notify, sendQueuedEmails } from "@/modules/notifications/service";
import { recordAudit } from "@/modules/system/service";
import { EventTask, type EventTaskDoc } from "./model";
import { getTimelineSteps } from "./queries";
import type { TaskInput, TaskRef, TimelineInput } from "./schema";

const MAX_TASKS = 100;

/** A list of an event that is over or was cancelled can be read, not changed. */
async function stillPlanned(person: Person, event: EventPlanDoc): Promise<void> {
  const { stage } = await eventFacts(person, event);
  if (stage === "over" || stage === "cancelled") throw new AppError("ILLEGAL_TRANSITION");
}

/** Two people who change one list at the same moment wait for each other. */
const holdEvent = (event: EventPlanDoc) => EventPlan.updateOne({ _id: event._id }, { $set: { guestsChangedAt: new Date() } });

/** Somebody who joined this event and may do more than look. */
async function memberFor(person: Person, event: EventPlanDoc, id: string | null) {
  if (!id) return null;
  const member = await scoped(FamilyMember, person).findOne({ _id: id, eventId: event._id, status: "active" });
  if (!member || !allows(member.permission, "comment")) throw new AppError("VALIDATION", { fieldErrors: { assignee: "validation.chooseOne" } });
  return member;
}

type Member = NonNullable<Awaited<ReturnType<typeof memberFor>>>;
async function tellAssignee(person: Person, event: EventPlanDoc, member: Member | null, task: string): Promise<Types.ObjectId[]> {
  if (!member?.userId || member.userId.equals(person.userId)) return [];
  const label = await eventLabel(person, event);
  return notify(person, "taskAssigned", {
    to: member.userId,
    params: (locale) => ({ name: person.name, task, event: label(locale) }),
    link: `/account/events/${event._id.toHexString()}/timeline`,
  });
}

/** A task of their own: a new one, or a change to one. */
export async function saveTask(person: Person, input: TaskInput): Promise<void> {
  const { event } = await openEvent(person, input.eventId, "edit");
  await stillPlanned(person, event);
  const title = cleanText(input.title, { maxLength: 150 });
  if (!title) throw new AppError("VALIDATION", { fieldErrors: { title: "validation.required" } });
  const emails = await withTransaction(async () => {
    await holdEvent(event);
    const member = await memberFor(person, event, input.assignee);
    const values = { title, dueDate: input.due, assigneeId: member?._id ?? null };
    if (!input.id) {
      if ((await scoped(EventTask, person).countDocuments({ eventId: event._id, stepKey: null })) >= MAX_TASKS) {
        throw new AppError("QUOTA_EXCEEDED", { messageKey: "family.timeline.full", values: { max: MAX_TASKS } });
      }
      await EventTask.create([{ ...values, eventId: event._id, businessId: person.businessId, createdBy: person.userId }]);
      await logActivity(person, event._id, "task_added", title);
      return tellAssignee(person, event, member, title);
    }
    const before = await EventTask.findOneAndUpdate(
      { _id: input.id, eventId: event._id, businessId: person.businessId, stepKey: null, archivedAt: null },
      { $set: values, $inc: { version: 1 } },
    ).lean<EventTaskDoc>();
    if (!before) throw notFound();
    return member && !before.assigneeId?.equals(member._id) ? tellAssignee(person, event, member, title) : [];
  });
  await sendQueuedEmails(person, emails);
}

/** The row behind a task, and what it is called. A step gets its row the first time somebody does something with it. */
async function rowOf(person: Person, event: EventPlanDoc, task: TaskRef["task"]): Promise<{ row: EventTaskDoc; title: string; auto: boolean }> {
  if ("id" in task) {
    const row = await scoped(EventTask, person).findOne({ _id: task.id, eventId: event._id, stepKey: null });
    if (!row) throw notFound();
    return { row: row as EventTaskDoc, title: row.title, auto: false };
  }
  const step = (await getTimelineSteps(person)).find((s) => s.key === task.step);
  if (!step) throw notFound();
  const found = await scoped(EventTask, person).findOne({ eventId: event._id, stepKey: step.key });
  const row = found ?? (await EventTask.create([{ eventId: event._id, stepKey: step.key, businessId: person.businessId, createdBy: person.userId }]))[0]!;
  return { row: row as EventTaskDoc, title: step.title.en, auto: step.autoRule !== null };
}

/** Whoever helps to plan ticks any task; whoever was asked to do a task ticks that one. */
export async function setTaskDone(person: Person, { eventId, task }: TaskRef, done: boolean): Promise<void> {
  const { event, level } = await openEvent(person, eventId, "comment");
  await stillPlanned(person, event);
  await withTransaction(async () => {
    await holdEvent(event);
    const { row, title, auto } = await rowOf(person, event, task);
    if (!allows(level, "edit")) {
      const me = await scoped(FamilyMember, person).findOne({ eventId: event._id, userId: person.userId, status: "active" });
      if (!me || !row.assigneeId?.equals(me._id)) throw new AppError("FORBIDDEN");
    }
    if (auto) throw new AppError("ILLEGAL_TRANSITION");
    if (row.done === done) return; // a second tap
    await EventTask.updateOne(
      { _id: row._id },
      { $set: { done, doneAt: done ? new Date() : null, doneBy: done ? person.userId : null, doneByName: done ? person.name : "" }, $inc: { version: 1 } },
    );
    await logActivity(person, event._id, done ? "task_done" : "task_reopened", title);
  });
}

export async function assignTask(person: Person, { eventId, task }: TaskRef, assignee: string | null): Promise<void> {
  const { event } = await openEvent(person, eventId, "edit");
  await stillPlanned(person, event);
  const emails = await withTransaction(async () => {
    await holdEvent(event);
    const member = await memberFor(person, event, assignee);
    const { row, title } = await rowOf(person, event, task);
    if (String(row.assigneeId ?? "") === String(member?._id ?? "")) return [];
    await EventTask.updateOne({ _id: row._id }, { $set: { assigneeId: member?._id ?? null }, $inc: { version: 1 } });
    return tellAssignee(person, event, member, title);
  });
  await sendQueuedEmails(person, emails);
}

/** Only a task of their own; the steps of the list belong to the owner. */
export async function removeTask(person: Person, eventId: string, id: string): Promise<void> {
  const { event } = await openEvent(person, eventId, "edit");
  const done = await EventTask.updateOne(
    { _id: id, eventId: event._id, businessId: person.businessId, stepKey: null, archivedAt: null },
    { $set: { archivedAt: new Date() }, $inc: { version: 1 } },
  );
  if (done.matchedCount === 0) throw notFound();
}

/** The owner's list (TL-02). It counts for every event that is still planned, from the next look on. */
export async function saveTimeline(owner: BusinessContext & { userId: Types.ObjectId }, input: TimelineInput): Promise<void> {
  const steps = input.steps
    .map((s) => ({
      key: s.key || `step-${randomBytes(6).toString("hex")}`,
      title: { en: cleanText(s.en, { maxLength: 120 }), bn: cleanText(s.bn, { maxLength: 120 }) },
      daysBefore: s.daysBefore,
      autoRule: s.autoRule,
    }))
    .sort((a, b) => b.daysBefore - a.daysBefore);
  if (new Set(steps.map((s) => s.key)).size !== steps.length) throw new AppError("VALIDATION");
  const readable = (list: readonly { title?: { en?: string | null } | null; daysBefore: number }[]) => ({ steps: list.map((s) => `${s.daysBefore} days: ${s.title?.en ?? ""}`).join(", ") });
  await withTransaction(async () => {
    const row = await Settings.findOneAndUpdate(
      { businessId: owner.businessId, version: input.version },
      { $set: { defaultTimeline: steps }, $inc: { version: 1 } },
      { returnDocument: "before", runValidators: true },
    ).lean();
    if (!row) throw conflict();
    await recordAudit(owner, {
      actorUserId: owner.userId,
      actorRole: "owner",
      category: "settings",
      action: "settings.timeline_changed",
      entity: "business",
      entityId: owner.businessId.toHexString(),
      before: readable(row.defaultTimeline),
      after: readable(steps),
    });
  });
}
