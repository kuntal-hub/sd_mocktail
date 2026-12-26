import { Types } from "mongoose";
import { type DayAnswer, dayAnswer } from "@/core/availability";
import { addDays, isLocalDate, type LocalDate, toLocalDate } from "@/core/dates";
import type { BookingStatus } from "@/core/workflow";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { getBookingRules } from "@/modules/business/queries";
import { Booking, CalendarBlock } from "./model";

/** Bookings that take a place on their day: confirmed and not over (D-074). */
const TAKES_PLACE: BookingStatus[] = ["CONFIRMED", "VENDOR_ASSIGNED", "PREPARATION", "IN_PROGRESS"];

/**
 * For the date step of the event wizard (Phase 6), the quick quote and every other form that asks a
 * customer for a day. Safe to send to anyone: it never says why a day is closed or how many events
 * there are. "ask" does not refuse the request.
 */
export async function checkDate(ctx: BusinessContext, date: LocalDate): Promise<DayAnswer> {
  if (!isLocalDate(date)) return "past";
  await connectDb();
  const [rules, blocked, events] = await Promise.all([
    getBookingRules(ctx),
    scoped(CalendarBlock, ctx).exists({ date }),
    scoped(Booking, ctx).countDocuments({ eventDate: date, status: { $in: TAKES_PLACE } }),
  ]);
  return dayAnswer({ date, blocked: Boolean(blocked), events }, { today: toLocalDate(), ...rules });
}

/** The first day a customer may choose, for the smallest date of a date picker. */
export async function firstBookableDay(ctx: BusinessContext): Promise<LocalDate> {
  const { minNoticeDays } = await getBookingRules(ctx);
  return addDays(toLocalDate(), minNoticeDays);
}

// --- Owner only ---

export interface BlockedDay {
  id: string;
  date: LocalDate;
  reason: string;
}

export async function listBlockedDays(owner: BusinessContext): Promise<BlockedDay[]> {
  await connectDb();
  const rows = await scoped(CalendarBlock, owner).find({ date: { $gte: toLocalDate() } }).sort({ date: 1 }).limit(400);
  return rows.map((r) => ({ id: r._id.toHexString(), date: r.date, reason: r.reason ?? "" }));
}

/** What the owner should know about a day before they promise it. Empty: nothing speaks against it. */
export async function dayWarnings(owner: BusinessContext, date: LocalDate | null, exceptBookingId?: string): Promise<string[]> {
  if (!date) return [];
  await connectDb();
  const [rules, block, events] = await Promise.all([
    getBookingRules(owner),
    scoped(CalendarBlock, owner).findOne({ date }),
    scoped(Booking, owner).countDocuments({
      eventDate: date,
      status: { $in: TAKES_PLACE },
      ...(exceptBookingId ? { _id: { $ne: new Types.ObjectId(exceptBookingId) } } : {}),
    }),
  ]);
  const others = `${events} other ${events === 1 ? "event is" : "events are"} confirmed for this day`;
  const full = rules.maxEventsPerDay !== null && events >= rules.maxEventsPerDay;
  return [
    ...(block ? [`You closed this day${block.reason ? `: ${block.reason}` : ""}.`] : []),
    ...(full ? [`${others}, and you take at most ${rules.maxEventsPerDay}.`] : events > 0 ? [`${others}.`] : []),
  ];
}
