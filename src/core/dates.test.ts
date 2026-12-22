import { describe, expect, it } from "vitest";
import {
  addDays,
  daysBetween,
  eventWindow,
  formatDate,
  formatTime,
  isLocalDate,
  isLocalTime,
  kolkataYear,
  localToUtc,
  toLocalDate,
} from "./dates";

describe("calendar date validation", () => {
  it("accepts real dates only", () => {
    expect(isLocalDate("2026-12-22")).toBe(true);
    expect(isLocalDate("2028-02-29")).toBe(true);
    expect(isLocalDate("2026-02-29")).toBe(false);
    expect(isLocalDate("2026-13-01")).toBe(false);
    expect(isLocalDate("2026-04-31")).toBe(false);
    expect(isLocalDate("22-12-2026")).toBe(false);
    expect(isLocalDate("")).toBe(false);
    expect(isLocalDate(20261222)).toBe(false);
  });

  it("accepts 24-hour local times", () => {
    expect(isLocalTime("00:00")).toBe(true);
    expect(isLocalTime("23:59")).toBe(true);
    expect(isLocalTime("24:00")).toBe(false);
    expect(isLocalTime("7:30")).toBe(false);
    expect(isLocalTime("18:60")).toBe(false);
  });
});

describe("Asia/Kolkata conversion", () => {
  it("converts local wall-clock time to UTC (+05:30)", () => {
    expect(localToUtc("2026-12-22", "18:30").toISOString()).toBe("2026-12-22T13:00:00.000Z");
    expect(localToUtc("2026-12-22", "03:00").toISOString()).toBe("2026-12-21T21:30:00.000Z");
  });

  it("finds the Kolkata calendar date of a UTC instant", () => {
    expect(toLocalDate(new Date("2026-12-21T18:29:59Z"))).toBe("2026-12-21");
    expect(toLocalDate(new Date("2026-12-21T18:30:00Z"))).toBe("2026-12-22");
  });

  it("uses the Kolkata year for readable numbers", () => {
    // 31 Dec 2026, 19:00 UTC is already 1 Jan 2027 in Kolkata.
    expect(kolkataYear(new Date("2026-12-31T19:00:00Z"))).toBe(2027);
    expect(kolkataYear(new Date("2026-12-31T18:00:00Z"))).toBe(2026);
  });

  it("adds and counts calendar days across months and leap years", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(daysBetween("2026-12-22", "2027-01-05")).toBe(14);
    expect(daysBetween("2027-01-05", "2026-12-22")).toBe(-14);
  });

  it("rejects invalid input instead of guessing", () => {
    expect(() => localToUtc("2026-02-30", "10:00")).toThrow(RangeError);
    expect(() => localToUtc("2026-02-10", "25:00")).toThrow(RangeError);
  });
});

describe("event window (D-015)", () => {
  it("keeps a same-day event on its date", () => {
    const w = eventWindow({ eventDate: "2026-12-22", startTime: "18:00", endTime: "23:00" });
    expect(w.overnight).toBe(false);
    expect(w.durationMinutes).toBe(300);
    expect(w.startsAt.toISOString()).toBe("2026-12-22T12:30:00.000Z");
  });

  it("moves the end to the next day when the event runs past midnight", () => {
    const w = eventWindow({ eventDate: "2026-12-31", startTime: "20:00", endTime: "02:00" });
    expect(w.overnight).toBe(true);
    expect(w.durationMinutes).toBe(360);
    expect(w.endsAt.toISOString()).toBe("2026-12-31T20:30:00.000Z");
    expect(toLocalDate(w.endsAt)).toBe("2027-01-01");
  });

  it("treats equal start and end as a full day", () => {
    const w = eventWindow({ eventDate: "2026-12-22", startTime: "10:00", endTime: "10:00" });
    expect(w.overnight).toBe(true);
    expect(w.durationMinutes).toBe(24 * 60);
  });
});

describe("display formatting", () => {
  it("uses Western digits in both languages", () => {
    const en = formatDate("2026-12-22", "en");
    const bn = formatDate("2026-12-22", "bn");
    expect(en).toContain("22");
    expect(en).toContain("2026");
    expect(bn).toContain("22");
    expect(bn).toContain("2026");
    expect(bn).not.toMatch(/[০-৯]/);
    expect(formatTime("18:30", "bn")).not.toMatch(/[০-৯]/);
  });

  it("shows instants in Kolkata time", () => {
    expect(formatTime(new Date("2026-12-22T13:00:00Z"), "en")).toMatch(/6:30/);
  });
});
