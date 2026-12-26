import { compareLocalDates, daysBetween, type LocalDate } from "./dates";

/**
 * What a customer hears about a day (BME-04, BME-05). `ask`: the day is closed or full, they read
 * "Please check with us for this date" and may still send their request. The reason and the number of
 * events are only for the owner.
 */
export type DayAnswer = "open" | "ask" | "too_soon" | "past";

export function dayAnswer(
  day: { date: LocalDate; blocked: boolean; events: number },
  rules: { today: LocalDate; minNoticeDays: number; maxEventsPerDay: number | null },
): DayAnswer {
  if (compareLocalDates(day.date, rules.today) < 0) return "past";
  if (daysBetween(rules.today, day.date) < rules.minNoticeDays) return "too_soon";
  const full = rules.maxEventsPerDay !== null && day.events >= rules.maxEventsPerDay;
  return day.blocked || full ? "ask" : "open";
}
