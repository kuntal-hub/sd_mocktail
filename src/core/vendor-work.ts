import { addDays, compareLocalDates, type LocalDate } from "./dates";

/** What a vendor tells the owner about their work: rates, photos and free days (VEN-04 to VEN-06). */

/** How a vendor charges. The same units as the catalogue, but these rates never set a customer price. */
export const RATE_UNITS = [
  "FIXED",
  "PER_PERSON",
  "PER_PLATE",
  "PER_UNIT",
  "PER_HOUR",
  "PER_DAY",
  "PER_TRIP",
] as const;
export type RateUnit = (typeof RATE_UNITS)[number];

/** `replaced`: a newer rate was approved in its place. `withdrawn`: the vendor took it back. */
export const RATE_STATUSES = ["pending", "approved", "rejected", "replaced", "withdrawn"] as const;
export type RateStatus = (typeof RATE_STATUSES)[number];
/** The ones a vendor and the owner still see. */
export const LIVE_RATE_STATUSES = ["pending", "approved", "rejected"] as const satisfies readonly RateStatus[];
export type LiveRateStatus = (typeof LIVE_RATE_STATUSES)[number];

export const PHOTO_STATUSES = ["pending", "approved", "rejected"] as const;
export type PhotoStatus = (typeof PHOTO_STATUSES)[number];
/** The owner may take an approved photo down again, or change their mind about a rejected one. */
export const PHOTO_TRANSITIONS = {
  pending: ["approved", "rejected"],
  approved: ["rejected"],
  rejected: ["approved"],
} as const satisfies Record<PhotoStatus, readonly PhotoStatus[]>;

export const MAX_VENDOR_RATES = 60;
export const MAX_PORTFOLIO_PHOTOS = 30;
/** A photo is made smaller in the browser first; this is the largest file a person may pick. */
export const MAX_PHOTO_PICK_BYTES = 20_000_000;

/** `blocked` means "not working that day". A day without a mark is unknown, not free. */
export const DAY_STATES = ["available", "busy", "blocked"] as const;
export type DayState = (typeof DAY_STATES)[number];

/** How far ahead a vendor can plan, and how many days one change may cover. */
export const CALENDAR_DAYS_AHEAD = 730;
export const MAX_DAYS_PER_CHANGE = 92;

export interface MarkedDay {
  date: LocalDate;
  state: DayState;
  /** busy because of work from us, not because the vendor said so */
  fromWork: boolean;
}

/** Work from us always makes a day busy, whatever the vendor marked. Null: nothing is known. */
export function markedDay(row: {
  date: LocalDate;
  manualState?: DayState | null;
  assignmentIds: readonly unknown[];
}): MarkedDay | null {
  if (row.assignmentIds.length > 0) return { date: row.date, state: "busy", fromWork: true };
  return row.manualState ? { date: row.date, state: row.manualState, fromWork: false } : null;
}

export interface DayRange {
  from: LocalDate;
  to: LocalDate;
  state: DayState;
  fromWork: boolean;
}

/** What a customer may know about a vendor's day (CMP-01): no reason, and no mark is no promise. */
export type DayMark = "free" | "taken" | "unknown";
export function dayMark(row: { manualState?: DayState | null; assignmentIds: readonly unknown[] }): DayMark {
  if (row.assignmentIds.length > 0 || row.manualState === "busy" || row.manualState === "blocked") return "taken";
  return row.manualState === "available" ? "free" : "unknown";
}

/** How many vendors stand side by side (§14.10). */
export const COMPARE_WIDE = 3;
export const COMPARE_NARROW = 2;
/** How many vendors a customer can wish for with one event. */
export const MAX_VENDOR_WISHES = 5;

/** Neighbouring days with the same mark as one line, for lists and screen readers. */
export function dayRanges(days: readonly MarkedDay[]): DayRange[] {
  const ranges: DayRange[] = [];
  for (const day of [...days].sort((a, b) => compareLocalDates(a.date, b.date))) {
    const last = ranges.at(-1);
    if (last && last.state === day.state && last.fromWork === day.fromWork && addDays(last.to, 1) === day.date) {
      last.to = day.date;
    } else {
      ranges.push({ from: day.date, to: day.date, state: day.state, fromWork: day.fromWork });
    }
  }
  return ranges;
}

/** Every date from `from` to `to`, both included. */
export function datesBetween(from: LocalDate, to: LocalDate): LocalDate[] {
  const dates: LocalDate[] = [];
  for (let date = from; compareLocalDates(date, to) <= 0; date = addDays(date, 1)) dates.push(date);
  return dates;
}

/** Why giving a vendor work on a day needs a second look (VEN-05). */
export interface DayClash {
  date: LocalDate;
  reason: "blocked" | "busy" | "otherWork";
}

export function dayClash(row: {
  date: LocalDate;
  manualState?: DayState | null;
  assignmentIds: readonly unknown[];
}): DayClash | null {
  if (row.assignmentIds.length > 0) return { date: row.date, reason: "otherWork" };
  if (row.manualState === "blocked" || row.manualState === "busy") return { date: row.date, reason: row.manualState };
  return null;
}
