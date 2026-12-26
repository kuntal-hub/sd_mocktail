import { describe, expect, it } from "vitest";
import { type AppError, isAppError } from "../errors";
import {
  allowedBookingMoves,
  allVendorsAccepted,
  BOOKING_ACTORS,
  BOOKING_STATUS_LABELS,
  BOOKING_STATUSES,
  type BookingActor,
  type BookingFacts,
  type BookingStatus,
  canCancel,
  isBookingStatus,
  moveBooking,
} from "./booking";

/** requirements §15.2, written out by hand on purpose: it must not be read from the code it checks. */
const TABLE: readonly [BookingStatus, BookingStatus, readonly BookingActor[]][] = [
  ["DRAFT", "ENQUIRY_SUBMITTED", ["customer", "owner"]],
  ["ENQUIRY_SUBMITTED", "UNDER_REVIEW", ["owner"]],
  ["UNDER_REVIEW", "VENDOR_QUOTE_REQUESTED", ["owner"]],
  ["VENDOR_QUOTE_REQUESTED", "VENDOR_QUOTE_RECEIVED", ["vendor"]],
  ["UNDER_REVIEW", "QUOTATION_PREPARED", ["owner"]],
  // D-211: without waiting for a vendor who does not answer.
  ["VENDOR_QUOTE_REQUESTED", "QUOTATION_PREPARED", ["owner"]],
  ["VENDOR_QUOTE_RECEIVED", "QUOTATION_PREPARED", ["owner"]],
  ["QUOTATION_PREPARED", "QUOTATION_SENT", ["owner"]],
  ["QUOTATION_SENT", "NEGOTIATION", ["customer"]],
  ["NEGOTIATION", "QUOTATION_PREPARED", ["owner"]],
  ["QUOTATION_SENT", "AWAITING_ADVANCE", ["customer"]],
  ["AWAITING_ADVANCE", "CONFIRMED", ["owner"]],
  ["CONFIRMED", "VENDOR_ASSIGNED", ["owner", "system"]],
  ["VENDOR_ASSIGNED", "PREPARATION", ["owner", "vendor", "system"]],
  ["PREPARATION", "IN_PROGRESS", ["owner", "vendor", "system"]],
  ["IN_PROGRESS", "COMPLETED", ["owner"]],
  // Any before Completed → Cancelled: the owner. WF-03: a customer may also reject a sent quotation.
  ["DRAFT", "CANCELLED", ["owner"]],
  ["ENQUIRY_SUBMITTED", "CANCELLED", ["owner"]],
  ["UNDER_REVIEW", "CANCELLED", ["owner"]],
  ["VENDOR_QUOTE_REQUESTED", "CANCELLED", ["owner"]],
  ["VENDOR_QUOTE_RECEIVED", "CANCELLED", ["owner"]],
  ["QUOTATION_PREPARED", "CANCELLED", ["owner"]],
  ["QUOTATION_SENT", "CANCELLED", ["owner", "customer"]],
  ["NEGOTIATION", "CANCELLED", ["owner"]],
  ["AWAITING_ADVANCE", "CANCELLED", ["owner"]],
  ["CONFIRMED", "CANCELLED", ["owner"]],
  ["VENDOR_ASSIGNED", "CANCELLED", ["owner"]],
  ["PREPARATION", "CANCELLED", ["owner"]],
  ["IN_PROGRESS", "CANCELLED", ["owner"]],
  ["CANCELLED", "REFUND_PENDING", ["owner", "system"]],
  ["REFUND_PENDING", "REFUNDED", ["owner", "system"]],
];

/** Facts under which every conditional step is satisfied. */
function goodFacts(to: BookingStatus): BookingFacts {
  return {
    quotationExpired: false,
    advance: { requiredPaise: 50_000, verifiedPaise: 50_000 },
    services: [{ needsVendor: true, assignmentStatus: "assigned" }],
    owedToCustomerPaise: to === "REFUNDED" ? 0 : 10_000,
    hasAcceptedPrice: true,
  };
}

function refusal(run: () => unknown): AppError {
  try {
    run();
  } catch (error) {
    if (isAppError(error)) return error;
    throw error;
  }
  throw new Error("expected the move to be refused");
}

describe("booking moves (WF-01)", () => {
  it.each(TABLE)("%s → %s is possible for %j", (from, to, actors) => {
    for (const actor of actors) {
      const move = moveBooking({ from, to, actor, facts: goodFacts(to), reason: "A reason" });
      expect(move).toMatchObject({ from, to, actor, isCorrection: false });
    }
  });

  it("refuses every move that is not in the table, for every actor", () => {
    const allowed = new Set(TABLE.flatMap(([from, to, actors]) => actors.map((a) => `${from}>${to}>${a}`)));
    let refused = 0;
    for (const from of BOOKING_STATUSES) {
      for (const to of BOOKING_STATUSES) {
        for (const actor of BOOKING_ACTORS) {
          if (allowed.has(`${from}>${to}>${actor}`)) continue;
          const error = refusal(() => moveBooking({ from, to, actor, facts: goodFacts(to), reason: "A reason" }));
          expect(error.code, `${actor}: ${from} → ${to}`).toBe("ILLEGAL_TRANSITION");
          refused += 1;
        }
      }
    }
    expect(refused).toBe(BOOKING_STATUSES.length ** 2 * BOOKING_ACTORS.length - allowed.size);
  });

  it("lists the allowed moves for each status and actor, exactly as the table", () => {
    for (const from of BOOKING_STATUSES) {
      for (const actor of BOOKING_ACTORS) {
        const expected = TABLE.filter(([f, , actors]) => f === from && actors.includes(actor)).map(([, to]) => to);
        expect([...allowedBookingMoves(from, actor)].sort()).toEqual(expected.sort());
      }
    }
  });

  it("lets a booking be cancelled from any state before Completed and from none after", () => {
    const can = BOOKING_STATUSES.filter(canCancel);
    expect(can).toEqual(BOOKING_STATUSES.slice(0, BOOKING_STATUSES.indexOf("COMPLETED")));
  });
});

describe("conditions of a move", () => {
  it("cannot accept an expired quotation (WF-04)", () => {
    const base = { from: "QUOTATION_SENT", to: "AWAITING_ADVANCE", actor: "customer" } as const;
    expect(refusal(() => moveBooking({ ...base, facts: { quotationExpired: true } })).messageKey).toBe(
      "workflow.errors.quotationExpired",
    );
    // Asking for a renewal goes to Negotiation, which has no such condition.
    expect(moveBooking({ ...base, to: "NEGOTIATION" }).to).toBe("NEGOTIATION");
  });

  it("confirms only with enough verified advance, or an override reason", () => {
    const base = { from: "AWAITING_ADVANCE", to: "CONFIRMED", actor: "owner" } as const;
    const short = { advance: { requiredPaise: 5_000_000, verifiedPaise: 4_999_999 } };
    expect(refusal(() => moveBooking({ ...base, facts: short })).messageKey).toBe("workflow.errors.advanceMissing");
    expect(refusal(() => moveBooking({ ...base, facts: short, reason: "   " })).messageKey).toBe(
      "workflow.errors.advanceMissing",
    );
    expect(moveBooking({ ...base, facts: short, reason: "Regular customer" })).toMatchObject({
      advanceOverridden: true,
      reason: "Regular customer",
    });
    expect(
      moveBooking({ ...base, facts: { advance: { requiredPaise: 5_000_000, verifiedPaise: 5_000_000 } } }),
    ).toMatchObject({ advanceOverridden: false });
    // An advance that was never set is unknown, not zero.
    const unknown = { advance: { requiredPaise: null, verifiedPaise: 1 } };
    expect(refusal(() => moveBooking({ ...base, facts: unknown })).messageKey).toBe("workflow.errors.advanceMissing");
  });

  it("needs an accepted assignment for every service that needs a vendor (WF-05)", () => {
    const base = { from: "CONFIRMED", to: "VENDOR_ASSIGNED", actor: "owner" } as const;
    const waiting = [
      { needsVendor: true, assignmentStatus: "assigned" },
      { needsVendor: true, assignmentStatus: "quote_submitted" },
    ] as const;
    expect(refusal(() => moveBooking({ ...base, facts: { services: waiting } })).messageKey).toBe(
      "workflow.errors.vendorsMissing",
    );
    expect(allVendorsAccepted(waiting)).toBe(false);
    expect(allVendorsAccepted([{ needsVendor: true, assignmentStatus: null }])).toBe(false);
    // In-house services need no vendor.
    const inHouse = [
      { needsVendor: false, assignmentStatus: null },
      { needsVendor: true, assignmentStatus: "preparing" },
    ] as const;
    expect(moveBooking({ ...base, facts: { services: inHouse } }).to).toBe("VENDOR_ASSIGNED");
  });

  it("needs a reason to cancel, and says when it was a rejected quotation (WF-03)", () => {
    const cancel = { from: "CONFIRMED", to: "CANCELLED", actor: "owner" } as const;
    expect(refusal(() => moveBooking(cancel)).messageKey).toBe("workflow.errors.reasonNeeded");
    expect(moveBooking({ ...cancel, reason: " Family matter " })).toMatchObject({ reason: "Family matter", cause: null });
    expect(
      moveBooking({ from: "QUOTATION_SENT", to: "CANCELLED", actor: "customer", reason: "Too expensive" }).cause,
    ).toBe("quotation_rejected");
  });

  it("goes to Refund Pending only when money is owed, and to Refunded only when none is", () => {
    const pending = { from: "CANCELLED", to: "REFUND_PENDING", actor: "owner" } as const;
    expect(refusal(() => moveBooking({ ...pending, facts: { owedToCustomerPaise: 0 } })).messageKey).toBe(
      "workflow.errors.nothingOwed",
    );
    expect(moveBooking({ ...pending, facts: { owedToCustomerPaise: 1 } }).to).toBe("REFUND_PENDING");
    const refunded = { from: "REFUND_PENDING", to: "REFUNDED", actor: "owner" } as const;
    expect(refusal(() => moveBooking({ ...refunded, facts: { owedToCustomerPaise: 1 } })).messageKey).toBe(
      "workflow.errors.stillOwed",
    );
    expect(moveBooking({ ...refunded, facts: { owedToCustomerPaise: 0 } }).to).toBe("REFUNDED");
  });

  it("fails loudly when the caller forgets a fact, instead of guessing", () => {
    expect(() => moveBooking({ from: "QUOTATION_SENT", to: "AWAITING_ADVANCE", actor: "customer" })).toThrow(TypeError);
    expect(() => moveBooking({ from: "AWAITING_ADVANCE", to: "CONFIRMED", actor: "owner" })).toThrow(TypeError);
    expect(() => moveBooking({ from: "CONFIRMED", to: "VENDOR_ASSIGNED", actor: "owner" })).toThrow(TypeError);
    expect(() => moveBooking({ from: "CANCELLED", to: "REFUND_PENDING", actor: "owner" })).toThrow(TypeError);
  });
});

describe("the owner's correction (WF-01)", () => {
  const correct = { from: "COMPLETED", to: "IN_PROGRESS", actor: "owner", correction: true } as const;
  const facts = { hasAcceptedPrice: true };

  it("may move to another status with a reason, and is marked as a correction", () => {
    expect(moveBooking({ ...correct, facts, reason: "Pressed by mistake" })).toMatchObject({
      isCorrection: true,
      reason: "Pressed by mistake",
    });
    expect(refusal(() => moveBooking({ ...correct, facts })).messageKey).toBe("workflow.errors.reasonNeeded");
  });

  it("is for the owner only", () => {
    for (const actor of ["customer", "vendor", "system"] as const) {
      expect(refusal(() => moveBooking({ ...correct, actor, facts, reason: "x" })).code).toBe("ILLEGAL_TRANSITION");
    }
  });

  it("never touches a draft and never stays in place", () => {
    for (const status of BOOKING_STATUSES) {
      const run = (from: BookingStatus, to: BookingStatus) =>
        refusal(() => moveBooking({ from, to, actor: "owner", correction: true, facts, reason: "x" })).code;
      expect(run(status, status)).toBe("ILLEGAL_TRANSITION");
      expect(run(status, "DRAFT")).toBe("ILLEGAL_TRANSITION");
      expect(run("DRAFT", status)).toBe("ILLEGAL_TRANSITION");
    }
  });

  it("cannot reach a stage that needs an accepted price without one", () => {
    const run = (to: BookingStatus) => () =>
      moveBooking({
        from: "UNDER_REVIEW",
        to,
        actor: "owner",
        correction: true,
        facts: { hasAcceptedPrice: false },
        reason: "x",
      });
    for (const to of ["AWAITING_ADVANCE", "CONFIRMED", "VENDOR_ASSIGNED", "PREPARATION", "IN_PROGRESS", "COMPLETED"] as const) {
      expect(refusal(run(to)).messageKey).toBe("workflow.errors.priceNotAccepted");
    }
    expect(run("QUOTATION_PREPARED")().to).toBe("QUOTATION_PREPARED");
  });
});

describe("status names", () => {
  it("has an owner label for every status", () => {
    expect(Object.keys(BOOKING_STATUS_LABELS)).toEqual([...BOOKING_STATUSES]);
  });

  it("recognises only real statuses", () => {
    expect(isBookingStatus("CONFIRMED")).toBe(true);
    expect(isBookingStatus("confirmed")).toBe(false);
    expect(isBookingStatus(null)).toBe(false);
  });
});
