import { describe, expect, it } from "vitest";
import { type AppError, isAppError } from "../errors";
import {
  allowedAssignmentMoves,
  ASSIGNMENT_ACTORS,
  ASSIGNMENT_STATUS_LABELS,
  ASSIGNMENT_STATUSES,
  type AssignmentActor,
  type AssignmentStatus,
  isAcceptedAssignment,
  isAssignmentStatus,
  isOpenAssignment,
  moveAssignment,
} from "./assignment";

/** WF-07 with VEN-07 and WF-08, written out by hand: it must not be read from the code it checks. */
const TABLE: readonly [AssignmentStatus, AssignmentStatus, readonly AssignmentActor[]][] = [
  ["requested", "accepted", ["vendor"]],
  ["requested", "rejected", ["vendor"]],
  ["accepted", "quote_submitted", ["vendor"]],
  ["accepted", "assigned", ["owner"]],
  ["quote_submitted", "quote_approved", ["owner"]],
  ["quote_submitted", "quote_declined", ["owner"]],
  ["quote_declined", "quote_submitted", ["vendor"]],
  ["quote_approved", "assigned", ["owner", "system"]],
  ["assigned", "preparing", ["owner", "vendor"]],
  ["preparing", "in_progress", ["owner", "vendor"]],
  ["in_progress", "completed", ["owner", "vendor"]],
  ["requested", "cancelled", ["owner"]],
  ["accepted", "cancelled", ["owner"]],
  ["quote_submitted", "cancelled", ["owner"]],
  ["quote_approved", "cancelled", ["owner"]],
  ["quote_declined", "cancelled", ["owner"]],
  ["assigned", "cancelled", ["owner"]],
  ["preparing", "cancelled", ["owner"]],
  ["in_progress", "cancelled", ["owner"]],
];

const facts = { agreedCostPaise: 12_000_000, bookingConfirmed: true };

function refusal(run: () => unknown): AppError {
  try {
    run();
  } catch (error) {
    if (isAppError(error)) return error;
    throw error;
  }
  throw new Error("expected the move to be refused");
}

describe("vendor assignment moves (WF-07)", () => {
  it.each(TABLE)("%s → %s is possible for %j", (from, to, actors) => {
    for (const actor of actors) {
      expect(moveAssignment({ from, to, actor, facts, reason: "A reason" })).toMatchObject({ from, to, actor });
    }
  });

  it("refuses every move that is not in the table, for every actor", () => {
    const allowed = new Set(TABLE.flatMap(([from, to, actors]) => actors.map((a) => `${from}>${to}>${a}`)));
    for (const from of ASSIGNMENT_STATUSES) {
      for (const to of ASSIGNMENT_STATUSES) {
        for (const actor of ASSIGNMENT_ACTORS) {
          if (allowed.has(`${from}>${to}>${actor}`)) continue;
          const error = refusal(() => moveAssignment({ from, to, actor, facts, reason: "A reason" }));
          expect(error.code, `${actor}: ${from} → ${to}`).toBe("ILLEGAL_TRANSITION");
        }
      }
    }
  });

  it("lists the allowed moves for each status and actor, exactly as the table", () => {
    for (const from of ASSIGNMENT_STATUSES) {
      for (const actor of ASSIGNMENT_ACTORS) {
        const expected = TABLE.filter(([f, , actors]) => f === from && actors.includes(actor)).map(([, to]) => to);
        expect([...allowedAssignmentMoves(from, actor)].sort()).toEqual(expected.sort());
      }
    }
  });
});

describe("conditions", () => {
  it("needs a reason to reject, decline or cancel", () => {
    const cases = [
      ["requested", "rejected", "vendor"],
      ["quote_submitted", "quote_declined", "owner"],
      ["assigned", "cancelled", "owner"],
    ] as const;
    for (const [from, to, actor] of cases) {
      expect(refusal(() => moveAssignment({ from, to, actor, facts, reason: " " })).messageKey).toBe(
        "workflow.errors.reasonNeeded",
      );
    }
  });

  it("assigns only with an agreed cost and a confirmed booking (WF-08)", () => {
    const base = { from: "quote_approved", to: "assigned", actor: "owner" } as const;
    expect(refusal(() => moveAssignment({ ...base, facts: { ...facts, agreedCostPaise: null } })).messageKey).toBe(
      "workflow.errors.costMissing",
    );
    expect(refusal(() => moveAssignment({ ...base, facts: { ...facts, bookingConfirmed: false } })).messageKey).toBe(
      "workflow.errors.bookingNotConfirmed",
    );
    // An agreed cost of zero is a real, stated amount; only a missing one is refused.
    expect(moveAssignment({ ...base, facts: { ...facts, agreedCostPaise: 0 } }).to).toBe("assigned");
    expect(() => moveAssignment(base)).toThrow(TypeError);
  });
});

describe("groups of statuses", () => {
  it("counts a vendor as on the job from Assigned onward", () => {
    expect(ASSIGNMENT_STATUSES.filter(isAcceptedAssignment)).toEqual(["assigned", "preparing", "in_progress", "completed"]);
  });

  it("treats rejected, completed and cancelled as closed", () => {
    expect(ASSIGNMENT_STATUSES.filter((s) => !isOpenAssignment(s))).toEqual(["rejected", "completed", "cancelled"]);
  });

  it("has an owner label for every status and recognises only real ones", () => {
    expect(Object.keys(ASSIGNMENT_STATUS_LABELS)).toEqual([...ASSIGNMENT_STATUSES]);
    expect(isAssignmentStatus("assigned")).toBe(true);
    expect(isAssignmentStatus("ASSIGNED")).toBe(false);
  });
});
