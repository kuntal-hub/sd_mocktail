import { toLocalDate } from "@/core/dates";
import { allows } from "@/core/family";
import { balanceDueOn, feesTotal, isCancelled, towardsAdvance } from "@/core/finance";
import { type AutoFacts, type AutoRule, autoState, byDue, DEFAULT_TIMELINE, isMoneyRule, stepDue, type TimelineStep } from "@/core/planning";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { Settings } from "@/modules/business/model";
import { getBookingRules } from "@/modules/business/queries";
import type { Text2 } from "@/modules/catalog/dto";
import { findPlanBooking } from "@/modules/events/facts";
import type { EventPlanDoc } from "@/modules/events/model";
import type { Person } from "@/modules/family/access";
import { FamilyMember } from "@/modules/family/model";
import type { OpenedEvent } from "@/modules/family/queries";
import { customerMoney, customerSide } from "@/modules/payments/queries";
import { EventTask } from "./model";
import type { TaskRef } from "./schema";

const stepsOf = (saved: readonly { key: string; title?: { en?: string | null; bn?: string | null } | null; daysBefore: number; autoRule?: string | null }[]): readonly TimelineStep[] =>
  saved.length === 0
    ? DEFAULT_TIMELINE
    : saved.map((s) => ({ key: s.key, title: { en: s.title?.en ?? "", bn: s.title?.bn || (s.title?.en ?? "") }, daysBefore: s.daysBefore, autoRule: (s.autoRule ?? null) as AutoRule | null }));

/** The owner's list of steps, or the first one while they have not written their own. */
export async function getTimelineSteps(ctx: BusinessContext): Promise<readonly TimelineStep[]> {
  await connectDb();
  const row = await Settings.findOne({ businessId: ctx.businessId }, { defaultTimeline: 1 }).lean();
  return stepsOf(row?.defaultTimeline ?? []);
}

/** Owner only: the same list as typed in the form. */
export async function getTimelineSettings(owner: BusinessContext) {
  await connectDb();
  const row = await Settings.findOne({ businessId: owner.businessId }, { defaultTimeline: 1, version: 1 }).lean();
  const saved = row?.defaultTimeline ?? [];
  const steps: readonly TimelineStep[] = saved.length > 0 ? saved.map((s) => ({ ...stepsOf([s])[0]!, title: { en: s.title?.en ?? "", bn: s.title?.bn ?? "" } })) : DEFAULT_TIMELINE;
  return {
    steps: steps.map((s) => ({ key: s.key, en: s.title.en, bn: s.title.bn, daysBefore: String(s.daysBefore), autoRule: s.autoRule ?? ("" as const) })),
    version: row?.version ?? 0,
  };
}

/** What the steps that complete themselves look at, with the last day to pay. */
async function autoFacts(ctx: BusinessContext, event: EventPlanDoc): Promise<{ facts: AutoFacts; payBy: string | null }> {
  const booking = await findPlanBooking(ctx, event);
  const agreedPaise = booking?.agreedPricePaise ?? null;
  // Before a price is accepted, and after a booking is cancelled, there is nothing to pay towards the event.
  if (!booking || agreedPaise === null || isCancelled(booking.status)) {
    return { facts: { status: booking?.status ?? null, agreedPaise, advancePaise: 0, receivedPaise: 0, duePaise: agreedPaise ?? 0 }, payBy: null };
  }
  const [payments, rules] = await Promise.all([customerMoney(ctx, [booking._id]), getBookingRules(ctx)]);
  const side = customerSide(booking, payments.get(booking._id.toHexString()) ?? []);
  return {
    facts: { status: booking.status, agreedPaise, advancePaise: booking.advanceRequiredPaise ?? 0, receivedPaise: towardsAdvance(side.receivedPaise, feesTotal(booking.fees)), duePaise: side.duePaise },
    payBy: balanceDueOn(booking.eventDate ?? null, rules.balanceDueDays),
  };
}

export interface TaskRow {
  /** how an action names it */
  ref: TaskRef["task"];
  title: Text2;
  due: string | null;
  /** its day is today or has passed */
  now: boolean;
  done: boolean;
  doneBy: string;
  /** it completes itself, so nobody ticks it */
  auto: boolean;
  assignee: { id: string; name: string } | null;
  /** this person was asked to do it */
  mine: boolean;
  mayTick: boolean;
}

export interface TimelineView {
  tasks: TaskRow[];
  /** people a task can be given to */
  people: { id: string; name: string }[];
}

/** Everything that is to be done for an event, for the person who asks. Payment steps only with the money (§14.11). */
export async function getTimeline(person: Person, { event, level, money, facts: about }: OpenedEvent): Promise<TimelineView> {
  const [steps, rows, members, { facts, payBy }] = await Promise.all([
    getTimelineSteps(person),
    scoped(EventTask, person).find({ eventId: event._id }).sort({ createdAt: 1 }),
    scoped(FamilyMember, person).find({ eventId: event._id, status: "active" }).sort({ createdAt: 1 }),
    autoFacts(person, event),
  ]);
  const today = toLocalDate();
  const startedOn = toLocalDate(event.createdAt);
  const open = about.stage !== "over" && about.stage !== "cancelled";
  const people = members.filter((m) => allows(m.permission, "comment")).map((m) => ({ id: m._id.toHexString(), name: m.name }));
  const me = members.find((m) => m.userId?.equals(person.userId))?._id.toHexString();
  const shared = (row: (typeof rows)[number] | undefined) => {
    const assignee = people.find((p) => p.id === row?.assigneeId?.toHexString()) ?? null;
    const mine = assignee !== null && assignee.id === me;
    return { assignee, mine, mayTick: open && (allows(level, "edit") || mine), doneBy: row?.doneByName ?? "" };
  };
  const isNow = (due: string | null) => due !== null && due <= today;

  const fromList = steps.flatMap((step): TaskRow[] => {
    if (!money && isMoneyRule(step.autoRule)) return [];
    const row = rows.find((r) => r.stepKey === step.key);
    const state = step.autoRule ? autoState(step.autoRule, facts) : row?.done ? "done" : "open";
    if (state === "not_needed") return [];
    const counted = stepDue(step.daysBefore, about.eventDate, startedOn);
    const due = step.autoRule === "final_paid" ? (payBy ?? counted) : counted;
    const auto = step.autoRule !== null;
    const { mayTick, doneBy, ...who } = shared(row);
    return [{ ref: { step: step.key }, title: step.title, due, now: isNow(due), done: state === "done", auto, ...who, mayTick: mayTick && !auto, doneBy: auto ? "" : doneBy }];
  });
  const own = rows
    .filter((r) => !r.stepKey)
    .map((r): TaskRow => ({ ref: { id: r._id.toHexString() }, title: { en: r.title, bn: r.title }, due: r.dueDate ?? null, now: isNow(r.dueDate ?? null), done: r.done, auto: false, ...shared(r) }));
  return { tasks: [...fromList, ...own].sort(byDue), people };
}
