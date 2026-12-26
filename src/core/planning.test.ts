import { describe, expect, it } from "vitest";
import { type AutoFacts, autoState, byDue, DEFAULT_TIMELINE, stepDue } from "./planning";

const facts: AutoFacts = { status: null, agreedPaise: null, advancePaise: 0, receivedPaise: 0, duePaise: 0 };
const agreed = { ...facts, status: "AWAITING_ADVANCE", agreedPaise: 100_000, advancePaise: 30_000, duePaise: 100_000 } as const;

describe("steps that complete themselves (TL-04)", () => {
  it("nothing is done before the plan is sent", () => {
    for (const { autoRule } of DEFAULT_TIMELINE) if (autoRule) expect(autoState(autoRule, facts)).toBe("open");
  });

  it("follow the booking", () => {
    expect(autoState("booking_created", { ...facts, status: "ENQUIRY_SUBMITTED" })).toBe("done");
    expect(autoState("quotation_accepted", { ...facts, status: "ENQUIRY_SUBMITTED" })).toBe("open");
    expect(autoState("quotation_accepted", agreed)).toBe("done");
    expect(autoState("vendors_confirmed", { ...agreed, status: "CONFIRMED" })).toBe("open");
    expect(autoState("vendors_confirmed", { ...agreed, status: "VENDOR_ASSIGNED" })).toBe("done");
  });

  it("the advance is done only when the money is there, and left out when it was waived", () => {
    expect(autoState("advance_received", { ...agreed, receivedPaise: 29_999 })).toBe("open");
    expect(autoState("advance_received", { ...agreed, receivedPaise: 30_000 })).toBe("done");
    expect(autoState("advance_received", { ...agreed, status: "CONFIRMED" })).toBe("not_needed");
  });

  it("the last payment is done when nothing is left to pay, and open again when a payment is voided", () => {
    expect(autoState("final_paid", { ...agreed, receivedPaise: 100_000, duePaise: 0 })).toBe("done");
    expect(autoState("final_paid", { ...agreed, receivedPaise: 60_000, duePaise: 40_000 })).toBe("open");
    expect(autoState("final_paid", facts)).toBe("open");
  });
});

describe("days of the steps (TL-01)", () => {
  it("counts back from the event", () => {
    expect(stepDue(30, "2027-03-01", "2026-12-01")).toBe("2027-01-30");
    expect(stepDue(0, "2027-03-01", "2026-12-01")).toBe("2027-03-01");
    expect(stepDue(30, null, "2026-12-01")).toBeNull();
  });
  it("never lies before the day the plan was made", () => {
    expect(stepDue(75, "2027-01-10", "2026-12-27")).toBe("2026-12-27");
  });
  it("puts the nearest day first and tasks without a day last", () => {
    const days = [{ due: null }, { due: "2027-02-01" }, { due: "2027-01-01" }].sort(byDue);
    expect(days.map((d) => d.due)).toEqual(["2027-01-01", "2027-02-01", null]);
  });
  it("the first list covers every step of §14.7 in both languages", () => {
    expect(DEFAULT_TIMELINE.map((s) => s.key)).toEqual(expect.arrayContaining(["booking", "advance", "catering", "decoration", "vendors", "final", "day"]));
    for (const s of DEFAULT_TIMELINE) expect(s.title.en && s.title.bn).toBeTruthy();
  });
});
