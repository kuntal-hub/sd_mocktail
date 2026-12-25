/**
 * Dates are stored in UTC and shown in Asia/Kolkata (requirements §4.2, D-015).
 * An event date is a calendar date plus local start and end times.
 *
 * India Standard Time is a fixed UTC+05:30 with no daylight saving, so conversion is plain arithmetic.
 */

export const TIME_ZONE = "Asia/Kolkata";
const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** "YYYY-MM-DD", a calendar date in Asia/Kolkata. */
export type LocalDate = string;
/** "HH:mm", 24-hour local time in Asia/Kolkata. */
export type LocalTime = string;

const LOCAL_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const LOCAL_TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function isLocalDate(value: unknown): value is LocalDate {
  if (typeof value !== "string") return false;
  const m = LOCAL_DATE_RE.exec(value);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 1900 || year > 2999 || month < 1 || month > 12 || day < 1) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

export function isLocalTime(value: unknown): value is LocalTime {
  return typeof value === "string" && LOCAL_TIME_RE.test(value);
}

function assertLocalDate(value: string): void {
  if (!isLocalDate(value)) throw new RangeError(`invalid date "${value}", expected YYYY-MM-DD`);
}

function assertLocalTime(value: string): void {
  if (!isLocalTime(value)) throw new RangeError(`invalid time "${value}", expected HH:mm`);
}

/** The Kolkata wall-clock parts of a UTC instant. */
export function kolkataParts(instant: Date): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
} {
  const shifted = new Date(instant.getTime() + IST_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
  };
}

/** The calendar date in Kolkata for an instant (default: now). */
export function toLocalDate(instant: Date = new Date()): LocalDate {
  const p = kolkataParts(instant);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
}

/** The Kolkata calendar year, used for readable numbers such as SD-BK-2026-0001 (D-016). */
export function kolkataYear(instant: Date = new Date()): number {
  return kolkataParts(instant).year;
}

/** Converts a Kolkata calendar date and wall-clock time to the UTC instant. */
export function localToUtc(date: LocalDate, time: LocalTime = "00:00"): Date {
  assertLocalDate(date);
  assertLocalTime(time);
  const [y, mo, d] = date.split("-").map(Number) as [number, number, number];
  const [h, mi] = time.split(":").map(Number) as [number, number];
  return new Date(Date.UTC(y, mo - 1, d, h, mi) - IST_OFFSET_MS);
}

export function addDays(date: LocalDate, days: number): LocalDate {
  assertLocalDate(date);
  if (!Number.isSafeInteger(days)) throw new RangeError("days must be an integer");
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const next = new Date(Date.UTC(y, m - 1, d) + days * DAY_MS);
  return `${next.getUTCFullYear()}-${pad2(next.getUTCMonth() + 1)}-${pad2(next.getUTCDate())}`;
}

/** Whole calendar days from `from` to `to` (negative if `to` is earlier). */
export function daysBetween(from: LocalDate, to: LocalDate): number {
  assertLocalDate(from);
  assertLocalDate(to);
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  return Math.round((b - a) / DAY_MS);
}

export function compareLocalDates(a: LocalDate, b: LocalDate): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export interface EventTimes {
  eventDate: LocalDate;
  startTime: LocalTime;
  endTime: LocalTime;
}

export interface EventWindow {
  startsAt: Date;
  endsAt: Date;
  /** True when the event ends after midnight, on the next calendar day (BME-04). */
  overnight: boolean;
  durationMinutes: number;
}

/**
 * Derives UTC start and end from the event's calendar date and local times (D-015).
 * If the end time is not after the start time, the event ends the next day.
 */
export function eventWindow({ eventDate, startTime, endTime }: EventTimes): EventWindow {
  const startsAt = localToUtc(eventDate, startTime);
  const overnight = endTime <= startTime;
  const endDate = overnight ? addDays(eventDate, 1) : eventDate;
  const endsAt = localToUtc(endDate, endTime);
  return {
    startsAt,
    endsAt,
    overnight,
    durationMinutes: Math.round((endsAt.getTime() - startsAt.getTime()) / 60000),
  };
}

/** Display locales: Western digits in both languages (§4.3, ARCHITECTURE §9). */
export function intlLocale(locale: "en" | "bn"): string {
  return locale === "bn" ? "bn-IN-u-nu-latn" : "en-IN";
}

/**
 * Node and browsers carry different versions of the month names: জানুয়ারী and ফেব্রুয়ারী in one,
 * জানুয়ারি and ফেব্রুয়ারি in the other. One spelling everywhere, or React finds two texts for one page.
 */
const LONG_ENDING = "\u09df\u09be\u09b0\u09c0".normalize("NFC");
const SHORT_ENDING = "\u09df\u09be\u09b0\u09bf".normalize("NFC");
const oneSpelling = (text: string): string => text.normalize("NFC").replaceAll(LONG_ENDING, SHORT_ENDING);

type DateInput = Date | LocalDate;

function toInstant(value: DateInput): Date {
  // A LocalDate is shown as that calendar day; noon avoids any edge at midnight.
  return typeof value === "string" ? localToUtc(value, "12:00") : value;
}

export type DateStyle = "short" | "medium" | "long" | "full";

/** "22 Dec 2026" / "22 ডিসে, 2026"; always in Asia/Kolkata. */
export function formatDate(value: DateInput, locale: "en" | "bn", style: DateStyle = "medium"): string {
  return oneSpelling(
    new Intl.DateTimeFormat(intlLocale(locale), { dateStyle: style, timeZone: TIME_ZONE }).format(toInstant(value)),
  );
}

/** Formats a LocalTime ("18:30") or an instant as "6:30 pm" in Kolkata time. */
export function formatTime(value: Date | LocalTime, locale: "en" | "bn"): string {
  const instant =
    typeof value === "string" ? (assertLocalTime(value), localToUtc("2000-01-01", value)) : value;
  return new Intl.DateTimeFormat(intlLocale(locale), {
    hour: "numeric",
    minute: "2-digit",
    timeZone: TIME_ZONE,
  }).format(instant);
}

export function formatDateTime(value: Date, locale: "en" | "bn"): string {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: TIME_ZONE,
  }).format(value);
}
