import { describe, expect, it } from "vitest";
import { suggestedCharge } from "./cancellation";

const tiers = [
  { daysBefore: 0, percentBp: 10_000 },
  { daysBefore: 30, percentBp: 1_000 },
  { daysBefore: 7, percentBp: 5_000 },
];
const base = { agreedPaise: 1_00_000_00, today: "2027-01-01" };

describe("suggestedCharge (D-038)", () => {
  it.each([
    ["2027-03-01", 10_000_00],
    ["2027-01-31", 10_000_00],
    ["2027-01-30", 50_000_00],
    ["2027-01-08", 50_000_00],
    ["2027-01-07", 1_00_000_00],
    ["2026-12-31", 1_00_000_00],
  ])("event on %s: %i paise", (eventDate, paise) => {
    expect(suggestedCharge(tiers, { ...base, eventDate })?.paise).toBe(paise);
  });

  it("proposes nothing without rules, a date or an agreed price", () => {
    expect(suggestedCharge([], { ...base, eventDate: "2027-03-01" })).toBeNull();
    expect(suggestedCharge(tiers, { ...base, eventDate: null })).toBeNull();
    expect(suggestedCharge(tiers, { ...base, agreedPaise: null, eventDate: "2027-03-01" })).toBeNull();
  });
});
