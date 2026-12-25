import { describe, expect, it } from "vitest";
import bn from "@messages/bn/workflow.json";
import en from "@messages/en/workflow.json";
import { ASSIGNMENT_STATUSES } from "./assignment";
import { BOOKING_STATUSES } from "./booking";
import { CLOSING_STEPS, customerStep, customerTimeline, TIMELINE_STEPS } from "./timeline";

const day = (d: number) => new Date(Date.UTC(2026, 11, d));

describe("customer timeline (WF-02)", () => {
  it("has a step for every status except an unsent draft", () => {
    for (const status of BOOKING_STATUSES) {
      if (status === "DRAFT") expect(customerStep(status)).toBeNull();
      else expect(customerStep(status), status).not.toBeNull();
    }
  });

  it("never lets a customer see vendor steps", () => {
    const seen = ["UNDER_REVIEW", "VENDOR_QUOTE_REQUESTED", "VENDOR_QUOTE_RECEIVED", "QUOTATION_PREPARED"] as const;
    expect(new Set(seen.map(customerStep))).toEqual(new Set(["preparing_quotation"]));
    expect([...TIMELINE_STEPS, ...CLOSING_STEPS].filter((s) => s.includes("vendor"))).toEqual([]);
  });

  it("marks what is done, current and still to come, with real times only", () => {
    const items = customerTimeline("AWAITING_ADVANCE", [
      { to: "ENQUIRY_SUBMITTED", at: day(1) },
      { to: "UNDER_REVIEW", at: day(2) },
      { to: "QUOTATION_PREPARED", at: day(3) },
      { to: "QUOTATION_SENT", at: day(4) },
      { to: "AWAITING_ADVANCE", at: day(5) },
    ]);
    expect(items.map((i) => i.state)).toEqual([
      "done", "done", "done", "current", "upcoming", "upcoming", "upcoming", "upcoming",
    ]);
    expect(items.map((i) => i.at?.getUTCDate() ?? null)).toEqual([1, 2, 4, 5, null, null, null, null]);
  });

  it("goes back while a quotation is being changed", () => {
    const items = customerTimeline("NEGOTIATION", [
      { to: "ENQUIRY_SUBMITTED", at: day(1) },
      { to: "UNDER_REVIEW", at: day(2) },
      { to: "QUOTATION_SENT", at: day(4) },
      { to: "NEGOTIATION", at: day(5) },
    ]);
    expect(items.find((i) => i.step === "preparing_quotation")?.state).toBe("current");
    expect(items.find((i) => i.step === "quotation_ready")).toEqual({ step: "quotation_ready", state: "upcoming", at: null });
  });

  it("shows a completed booking as fully done", () => {
    expect(new Set(customerTimeline("COMPLETED", []).map((i) => i.state))).toEqual(new Set(["done"]));
  });

  it("shows a cancelled booking as what happened and how it closed", () => {
    const items = customerTimeline("REFUND_PENDING", [
      { to: "ENQUIRY_SUBMITTED", at: day(1) },
      { to: "QUOTATION_SENT", at: day(4) },
      { to: "CANCELLED", at: day(6) },
      { to: "REFUND_PENDING", at: day(7) },
    ]);
    expect(items.map((i) => [i.step, i.state])).toEqual([
      ["received", "done"],
      ["quotation_ready", "done"],
      ["cancelled", "done"],
      ["refund_pending", "current"],
    ]);
  });

  it("is empty for a draft", () => {
    expect(customerTimeline("DRAFT", [])).toEqual([]);
  });

  it("has a text for every step and every assignment status, in both languages", () => {
    for (const messages of [en, bn]) {
      expect(Object.keys(messages.timeline)).toEqual([...TIMELINE_STEPS, ...CLOSING_STEPS]);
      expect(Object.keys(messages.assignment)).toEqual([...ASSIGNMENT_STATUSES]);
    }
  });
});
