import { addDays, type LocalDate } from "./dates";
import type { BookingStatus } from "./workflow";

/**
 * The planning timeline (§14.7). The owner's list of steps is counted back from the day of the event
 * each time it is read, so a new date moves every step and a voided payment opens its step again.
 */
export const AUTO_RULES = ["booking_created", "quotation_accepted", "advance_received", "vendors_confirmed", "final_paid"] as const;
export type AutoRule = (typeof AUTO_RULES)[number];

export interface TimelineStep {
  key: string;
  title: { en: string; bn: string };
  daysBefore: number;
  /** the step completes itself when this has happened; null = somebody ticks it */
  autoRule: AutoRule | null;
}

/** The list until the owner writes their own. */
export const DEFAULT_TIMELINE: readonly TimelineStep[] = [
  { key: "request", title: { en: "Send us your plan", bn: "আপনার পরিকল্পনা আমাদের পাঠান" }, daysBefore: 75, autoRule: "booking_created" },
  { key: "booking", title: { en: "Book: accept the quotation", bn: "বুকিং করুন: কোটেশন মেনে নিন" }, daysBefore: 60, autoRule: "quotation_accepted" },
  { key: "advance", title: { en: "Pay the advance", bn: "অগ্রিম টাকা দিন" }, daysBefore: 45, autoRule: "advance_received" },
  { key: "decoration", title: { en: "Decide on the decoration", bn: "সাজসজ্জা ঠিক করুন" }, daysBefore: 30, autoRule: null },
  { key: "catering", title: { en: "Settle the menu and the number of guests", bn: "মেনু ও অতিথির সংখ্যা চূড়ান্ত করুন" }, daysBefore: 14, autoRule: null },
  { key: "vendors", title: { en: "Everyone who works on the event is confirmed", bn: "অনুষ্ঠানে যাঁরা কাজ করবেন সবাই নিশ্চিত" }, daysBefore: 10, autoRule: "vendors_confirmed" },
  { key: "final", title: { en: "Pay the rest", bn: "বাকি টাকা মিটিয়ে দিন" }, daysBefore: 3, autoRule: "final_paid" },
  { key: "day", title: { en: "Get ready for the day", bn: "অনুষ্ঠানের দিনের প্রস্তুতি নিন" }, daysBefore: 1, autoRule: null },
];

/** What a payment step says is about money, so it is only for those who may see the money (§14.11). */
export const isMoneyRule = (rule: AutoRule | null): boolean => rule === "advance_received" || rule === "final_paid";

export interface AutoFacts {
  /** null while the plan was not sent */
  status: BookingStatus | null;
  /** the price the customer accepted; null before that */
  agreedPaise: number | null;
  advancePaise: number;
  receivedPaise: number;
  /** still to pay; zero or less when everything is paid */
  duePaise: number;
}

const VENDORS_SETTLED: ReadonlySet<BookingStatus> = new Set(["VENDOR_ASSIGNED", "PREPARATION", "IN_PROGRESS", "COMPLETED"]);
const PAST_ADVANCE: ReadonlySet<BookingStatus> = new Set(["CONFIRMED", ...VENDORS_SETTLED]);

/** "not_needed": the booking went on without it, so the step is left out instead of being called done. */
export function autoState(rule: AutoRule, facts: AutoFacts): "done" | "open" | "not_needed" {
  const { status, agreedPaise } = facts;
  const yes = (done: boolean) => (done ? "done" : "open");
  switch (rule) {
    case "booking_created":
      return yes(status !== null && status !== "DRAFT");
    case "quotation_accepted":
      return yes(agreedPaise !== null);
    case "advance_received":
      if (agreedPaise !== null && facts.advancePaise > 0 && facts.receivedPaise >= facts.advancePaise) return "done";
      return status !== null && PAST_ADVANCE.has(status) ? "not_needed" : "open";
    case "vendors_confirmed":
      return yes(status !== null && VENDORS_SETTLED.has(status));
    case "final_paid":
      return yes(agreedPaise !== null && facts.duePaise <= 0);
  }
}

/** The day of a step. When the event is closer than the list expects, a step never lies before the day the plan was made. */
export function stepDue(daysBefore: number, eventDate: LocalDate | null, startedOn: LocalDate): LocalDate | null {
  if (!eventDate) return null;
  const day = addDays(eventDate, -daysBefore);
  return day < startedOn ? startedOn : day;
}

/** Tasks with the nearest day first; those without a day come last, in the order they were given. */
export function byDue(a: { due: LocalDate | null }, b: { due: LocalDate | null }): number {
  if (a.due === b.due) return 0;
  if (a.due === null) return 1;
  if (b.due === null) return -1;
  return a.due < b.due ? -1 : 1;
}
