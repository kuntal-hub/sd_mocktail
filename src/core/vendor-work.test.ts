import { describe, expect, it } from "vitest";
import { datesBetween, dayClash, dayRanges, markedDay } from "./vendor-work";

const day = (date: string, state: "available" | "busy" | "blocked", fromWork = false) => ({ date, state, fromWork });

describe("a vendor's days", () => {
  it("work from us makes a day busy whatever the vendor marked", () => {
    expect(markedDay({ date: "2027-01-01", manualState: "available", assignmentIds: ["a"] })).toEqual(
      day("2027-01-01", "busy", true),
    );
    expect(markedDay({ date: "2027-01-01", manualState: "blocked", assignmentIds: [] })).toEqual(
      day("2027-01-01", "blocked"),
    );
    expect(markedDay({ date: "2027-01-01", manualState: null, assignmentIds: [] })).toBeNull();
  });

  it("joins neighbouring days, over the end of a month, and keeps different ones apart", () => {
    const days = [
      day("2027-02-02", "busy"),
      day("2027-01-31", "blocked"),
      day("2027-02-01", "blocked"),
      day("2027-02-03", "busy", true),
      day("2027-02-05", "busy", true),
    ];
    expect(dayRanges(days).map((r) => [r.from, r.to, r.state, r.fromWork])).toEqual([
      ["2027-01-31", "2027-02-01", "blocked", false],
      ["2027-02-02", "2027-02-02", "busy", false],
      ["2027-02-03", "2027-02-03", "busy", true],
      ["2027-02-05", "2027-02-05", "busy", true],
    ]);
    expect(dayRanges([])).toEqual([]);
  });

  it("lists both ends of a range", () => {
    expect(datesBetween("2027-02-27", "2027-03-01")).toEqual(["2027-02-27", "2027-02-28", "2027-03-01"]);
    expect(datesBetween("2027-02-27", "2027-02-27")).toEqual(["2027-02-27"]);
    expect(datesBetween("2027-02-27", "2027-02-26")).toEqual([]);
  });

  it("warns about other work, busy and blocked days, not about free or unmarked ones", () => {
    const row = (manualState: "available" | "busy" | "blocked" | null, assignmentIds: string[] = []) => ({
      date: "2027-01-01",
      manualState,
      assignmentIds,
    });
    expect(dayClash(row("blocked"))?.reason).toBe("blocked");
    expect(dayClash(row("busy"))?.reason).toBe("busy");
    expect(dayClash(row("available", ["a"]))?.reason).toBe("otherWork");
    expect(dayClash(row("available"))).toBeNull();
    expect(dayClash(row(null))).toBeNull();
  });
});
