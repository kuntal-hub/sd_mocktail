import { describe, expect, it } from "vitest";
import { dayAnswer } from "./availability";

const rules = { today: "2027-01-10", minNoticeDays: 3, maxEventsPerDay: 2 };
const day = { date: "2027-01-20", blocked: false, events: 0 };

describe("dayAnswer (BME-04, BME-05)", () => {
  it.each([
    ["an ordinary day", day, rules, "open"],
    ["yesterday", { ...day, date: "2027-01-09" }, rules, "past"],
    ["today with notice needed", { ...day, date: "2027-01-10" }, rules, "too_soon"],
    ["one day too soon", { ...day, date: "2027-01-12" }, rules, "too_soon"],
    ["exactly the notice", { ...day, date: "2027-01-13" }, rules, "open"],
    ["today without notice", { ...day, date: "2027-01-10" }, { ...rules, minNoticeDays: 0 }, "open"],
    ["one place left", { ...day, events: 1 }, rules, "open"],
    ["full", { ...day, events: 2 }, rules, "ask"],
    ["no limit", { ...day, events: 50 }, { ...rules, maxEventsPerDay: null }, "open"],
    ["closed by the owner", { ...day, blocked: true }, { ...rules, maxEventsPerDay: null }, "ask"],
    ["closed and too soon", { ...day, date: "2027-01-11", blocked: true }, rules, "too_soon"],
  ] as const)("%s", (_, given, by, answer) => {
    expect(dayAnswer(given, by)).toBe(answer);
  });
});
