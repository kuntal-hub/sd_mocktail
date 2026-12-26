import { Types } from "mongoose";
import { addDays, type LocalDate, toLocalDate } from "@/core/dates";
import { formatINR } from "@/core/money";
import type { BookingStatus } from "@/core/workflow";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { remindVendors } from "@/modules/assignments/service";
import { remindOnce, retryFailedEmails } from "@/modules/notifications/service";
import { openCustomerAccounts } from "@/modules/payments/due";
import { expireQuotations } from "@/modules/quotations/service";
import { hasReview } from "@/modules/reviews/queries";
import { cleanShareLinks } from "@/modules/shares/service";
import { remindTastings } from "@/modules/tastings/service";
import { Booking, type BookingDoc } from "./model";
import { tellCustomer, tellOwner } from "./notices";
import { loadCase, moveCase } from "./service";

/** Numbers only, so the answer of the job never holds personal data. */
export interface DailyReport {
  expired: number;
  reminders: number;
  started: number;
  emailsRetried: number;
  linksRemoved: number;
  /** parts that did not work; the others still ran */
  failed: string[];
}

const COMING: BookingStatus[] = ["CONFIRMED", "VENDOR_ASSIGNED", "PREPARATION"];
const SYSTEM = { role: "system", userId: null } as const;

/** Days before the event with their slack: when the job misses a day, the reminder still goes out. */
const REMINDERS = [
  { key: "d-7", from: 5, to: 7 },
  { key: "d-1", from: 0, to: 1 },
] as const;

/**
 * The daily job (§17.4, ARCHITECTURE §6.9). Safe to run twice: a reminder is sent once by its key,
 * and everything else has no effect the second time. No screen depends on it, because expired and
 * overdue states are also worked out when they are read.
 */
export async function runDailyJob(ctx: BusinessContext, now = new Date()): Promise<DailyReport> {
  const today = toLocalDate(now);
  const failed: string[] = [];
  const part = async (name: string, work: () => Promise<number>): Promise<number> => {
    try {
      return await work();
    } catch (error) {
      console.error(`daily job, ${name}: ${error instanceof Error ? error.message : "unknown error"}`);
      failed.push(name);
      return 0;
    }
  };
  return {
    expired: await part("quotations", () => expireQuotations(ctx, today)),
    started: await part("events", () => startEvents(ctx, today)),
    reminders: (await part("reminders", () => sendReminders(ctx, today))) + (await part("payments", () => remindPayments(ctx, today))) + (await part("reviews", () => askForReviews(ctx, now))) + (await part("tastings", () => remindTastings(ctx, today))),
    emailsRetried: await part("emails", () => retryFailedEmails(ctx, now)),
    linksRemoved: await part("links", () => cleanShareLinks(ctx, now)),
    failed,
  };
}

/** So many days before the last day to pay the customer is reminded; a missed run loses nothing. */
const PAYMENT_REMINDER_DAYS = 3;

/**
 * The customer hears before the last day to pay, the owner once it has passed. That day is part of
 * the key, so a new date of the event brings a new reminder.
 */
async function remindPayments(ctx: BusinessContext, today: LocalDate): Promise<number> {
  let sent = 0;
  for (const { bookingId, customer, dueOn, outstandingPaise, overdue } of await openCustomerAccounts(ctx, today)) {
    if (outstandingPaise <= 0 || !dueOn || (!overdue && dueOn > addDays(today, PAYMENT_REMINDER_DAYS))) continue;
    const done = await remindOnce(ctx, `payment:${bookingId}:${dueOn}:${overdue ? "late" : "due"}`, async () => {
      const booking = await loadCase(ctx, new Types.ObjectId(bookingId));
      const amount = formatINR(outstandingPaise);
      return overdue ? tellOwner(ctx, booking, "paymentOverdue", { name: customer, amount }) : tellCustomer(ctx, booking, "paymentDue", { amount }, "/payments");
    });
    if (done) sent += 1;
  }
  return sent;
}

/** The day after a booking is completed the customer is asked once how it was; after two weeks nobody is asked any more. */
async function askForReviews(ctx: BusinessContext, now: Date): Promise<number> {
  const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000);
  const rows = await scoped(Booking, ctx).find({ status: "COMPLETED", completedAt: { $gte: daysAgo(14), $lte: daysAgo(1) } });
  let sent = 0;
  for (const row of rows) {
    if (await hasReview(ctx, row._id)) continue;
    if (await remindOnce(ctx, `review:${row._id.toHexString()}`, async () => tellCustomer(ctx, await loadCase(ctx, row._id), "reviewRequest", {}, "/review"))) sent += 1;
  }
  return sent;
}

async function sendReminders(ctx: BusinessContext, today: LocalDate): Promise<number> {
  let sent = 0;
  for (const { key, from, to } of REMINDERS) {
    const rows = (await scoped(Booking, ctx).find({
      status: { $in: COMING },
      eventDate: { $gte: addDays(today, from), $lte: addDays(today, to) },
    })) as BookingDoc[];
    for (const row of rows) {
      const done = await remindOnce(ctx, `event:${row._id.toHexString()}:${row.eventDate}:${key}`, async () => {
        const booking = await loadCase(ctx, row._id);
        const emails: Types.ObjectId[] = await tellCustomer(ctx, booking, "eventReminder");
        return [...emails, ...(await remindVendors(ctx, booking))];
      });
      if (done) sent += 1;
    }
  }
  return sent;
}

/** On the day itself, or the day after when a run was missed, the booking moves to In Progress if everything before it was done (§15.2). */
async function startEvents(ctx: BusinessContext, today: LocalDate): Promise<number> {
  const rows = await scoped(Booking, ctx).find({ status: { $in: ["VENDOR_ASSIGNED", "PREPARATION"] }, eventDate: { $gte: addDays(today, -1), $lte: today } });
  for (const row of rows) {
    await withTransaction(async () => {
      let booking = await loadCase(ctx, row._id);
      const note = "The day of the event";
      const at = new Date();
      if (booking.status === "VENDOR_ASSIGNED") booking = await moveCase(ctx, booking, "PREPARATION", { actor: SYSTEM, note, at });
      if (booking.status === "PREPARATION") await moveCase(ctx, booking, "IN_PROGRESS", { actor: SYSTEM, note, at: new Date(at.getTime() + 1) });
    });
  }
  return rows.length;
}
