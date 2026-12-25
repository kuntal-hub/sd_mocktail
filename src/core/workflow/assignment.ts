import { AppError } from "../errors";
import type { Paise } from "../money";

/**
 * The vendor assignment machine (WF-07, WF-08, VEN-07), separate for each vendor on a booking.
 * A vendor first accepts the request, then quotes. Sending a new revision while a quotation is still
 * waiting for the owner does not change the status; after "declined" the vendor may quote again.
 */
export const ASSIGNMENT_STATUSES = [
  "requested",
  "accepted",
  "rejected",
  "quote_submitted",
  "quote_approved",
  "quote_declined",
  "assigned",
  "preparing",
  "in_progress",
  "completed",
  "cancelled",
] as const;
export type AssignmentStatus = (typeof ASSIGNMENT_STATUSES)[number];

export function isAssignmentStatus(value: unknown): value is AssignmentStatus {
  return typeof value === "string" && (ASSIGNMENT_STATUSES as readonly string[]).includes(value);
}

/** Names for the owner panel. The vendor panel uses `workflow.assignment.*` in messages. */
export const ASSIGNMENT_STATUS_LABELS: Readonly<Record<AssignmentStatus, string>> = {
  requested: "Requested",
  accepted: "Accepted",
  rejected: "Rejected",
  quote_submitted: "Quote submitted",
  quote_approved: "Quote approved",
  quote_declined: "Quote declined",
  assigned: "Assigned",
  preparing: "Preparing",
  in_progress: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const ASSIGNMENT_ACTORS = ["owner", "vendor", "system"] as const;
export type AssignmentActor = (typeof ASSIGNMENT_ACTORS)[number];

type Moves = Partial<Record<AssignmentStatus, readonly AssignmentActor[]>>;

const OWNER = ["owner"] as const;
const VENDOR = ["vendor"] as const;
const BOTH = ["owner", "vendor"] as const;

const TRANSITIONS: Readonly<Record<AssignmentStatus, Moves>> = {
  requested: { accepted: VENDOR, rejected: VENDOR, cancelled: OWNER },
  // Straight to assigned when owner and vendor agreed a cost without a written quotation.
  accepted: { quote_submitted: VENDOR, assigned: OWNER, cancelled: OWNER },
  rejected: {},
  quote_submitted: { quote_approved: OWNER, quote_declined: OWNER, cancelled: OWNER },
  // The system assigns approved vendors when the booking is confirmed.
  quote_approved: { assigned: ["owner", "system"], cancelled: OWNER },
  quote_declined: { quote_submitted: VENDOR, cancelled: OWNER },
  assigned: { preparing: BOTH, cancelled: OWNER },
  preparing: { in_progress: BOTH, cancelled: OWNER },
  // The vendor reports completion; the owner approves it separately (`completionApprovedAt`).
  in_progress: { completed: BOTH, cancelled: OWNER },
  completed: {},
  cancelled: {},
};

/** Moves this person may make from this status, before their conditions are checked. For showing buttons. */
export function allowedAssignmentMoves(from: AssignmentStatus, actor: AssignmentActor): AssignmentStatus[] {
  return ASSIGNMENT_STATUSES.filter((to) => TRANSITIONS[from][to]?.includes(actor));
}

const ON_THE_JOB: ReadonlySet<AssignmentStatus> = new Set(["assigned", "preparing", "in_progress", "completed"]);

/** The vendor has the job, at an agreed cost. Also what makes the agreed vendor cost count in the accounts. */
export function isAcceptedAssignment(status: AssignmentStatus): boolean {
  return ON_THE_JOB.has(status);
}

/** Something can still happen with this assignment. */
export function isOpenAssignment(status: AssignmentStatus): boolean {
  return Object.keys(TRANSITIONS[status]).length > 0;
}

export interface AssignmentFacts {
  /** The cost being frozen on the assignment (WF-08); null when none was agreed. */
  agreedCostPaise: Paise | null;
  /** The booking has reached Confirmed. */
  bookingConfirmed: boolean;
}

export interface AssignmentMoveRequest {
  from: AssignmentStatus;
  to: AssignmentStatus;
  actor: AssignmentActor;
  /** Needed for → assigned. */
  facts?: AssignmentFacts;
  /** Needed to reject, decline or cancel. */
  reason?: string;
}

export interface AssignmentMove {
  from: AssignmentStatus;
  to: AssignmentStatus;
  actor: AssignmentActor;
  reason: string | null;
}

const NEEDS_REASON: ReadonlySet<AssignmentStatus> = new Set(["rejected", "quote_declined", "cancelled"]);

/** Checks one move. Returns it when allowed; otherwise throws ILLEGAL_TRANSITION with a clear message. */
export function moveAssignment({ from, to, actor, facts, reason }: AssignmentMoveRequest): AssignmentMove {
  if (!TRANSITIONS[from][to]?.includes(actor)) throw new AppError("ILLEGAL_TRANSITION");
  const why = reason?.trim() || null;
  if (NEEDS_REASON.has(to) && !why) throw refuse("reasonNeeded");
  if (to === "assigned") {
    if (!facts) throw new TypeError("moveAssignment needs facts to assign a vendor");
    if (!facts.bookingConfirmed) throw refuse("bookingNotConfirmed");
    if (facts.agreedCostPaise === null) throw refuse("costMissing");
  }
  return { from, to, actor, reason: why };
}

function refuse(why: "reasonNeeded" | "bookingNotConfirmed" | "costMissing"): AppError {
  return new AppError("ILLEGAL_TRANSITION", { messageKey: `workflow.errors.${why}` });
}
