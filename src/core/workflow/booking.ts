import { AppError } from "../errors";
import type { Paise } from "../money";
import { type AssignmentStatus, isAcceptedAssignment } from "./assignment";

/**
 * The booking state machine (requirements §15.2, WF-01 to WF-05). Pure: the service loads the facts,
 * asks `moveBooking`, then writes the new status and the history row in one transaction.
 * Statuses are in the order of the journey; the order is used by `canCancel` and the timeline.
 */
export const BOOKING_STATUSES = [
  "DRAFT",
  "ENQUIRY_SUBMITTED",
  "UNDER_REVIEW",
  "VENDOR_QUOTE_REQUESTED",
  "VENDOR_QUOTE_RECEIVED",
  "QUOTATION_PREPARED",
  "QUOTATION_SENT",
  "NEGOTIATION",
  "AWAITING_ADVANCE",
  "CONFIRMED",
  "VENDOR_ASSIGNED",
  "PREPARATION",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
  "REFUND_PENDING",
  "REFUNDED",
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export function isBookingStatus(value: unknown): value is BookingStatus {
  return typeof value === "string" && (BOOKING_STATUSES as readonly string[]).includes(value);
}

/** Names for the owner panel (English only). Customers see `customerTimeline` instead. */
export const BOOKING_STATUS_LABELS: Readonly<Record<BookingStatus, string>> = {
  DRAFT: "Draft",
  ENQUIRY_SUBMITTED: "Enquiry submitted",
  UNDER_REVIEW: "Under review",
  VENDOR_QUOTE_REQUESTED: "Vendor quote requested",
  VENDOR_QUOTE_RECEIVED: "Vendor quote received",
  QUOTATION_PREPARED: "Quotation prepared",
  QUOTATION_SENT: "Quotation sent",
  NEGOTIATION: "Negotiation",
  AWAITING_ADVANCE: "Awaiting advance",
  CONFIRMED: "Confirmed",
  VENDOR_ASSIGNED: "Vendor assigned",
  PREPARATION: "Preparation",
  IN_PROGRESS: "In progress",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  REFUND_PENDING: "Refund pending",
  REFUNDED: "Refunded",
};

/** Who makes the move. A guest who sends a quick quote acts as "customer"; "system" is the daily job. */
export const BOOKING_ACTORS = ["customer", "owner", "vendor", "system"] as const;
export type BookingActor = (typeof BOOKING_ACTORS)[number];

type Moves = Partial<Record<BookingStatus, readonly BookingActor[]>>;

const OWNER = ["owner"] as const;
const WORK = ["owner", "vendor", "system"] as const;
const SETTLE = ["owner", "system"] as const;

/** The table of §15.2, one line per "From". */
const TRANSITIONS: Readonly<Record<BookingStatus, Moves>> = {
  // The owner writes down a request that came by phone or in person (D-210).
  DRAFT: { ENQUIRY_SUBMITTED: ["customer", "owner"], CANCELLED: OWNER },
  ENQUIRY_SUBMITTED: { UNDER_REVIEW: OWNER, CANCELLED: OWNER },
  UNDER_REVIEW: { VENDOR_QUOTE_REQUESTED: OWNER, QUOTATION_PREPARED: OWNER, CANCELLED: OWNER },
  // The owner may go on without a vendor who does not answer, or whom nobody replaces (D-211).
  VENDOR_QUOTE_REQUESTED: { VENDOR_QUOTE_RECEIVED: ["vendor"], QUOTATION_PREPARED: OWNER, CANCELLED: OWNER },
  VENDOR_QUOTE_RECEIVED: { QUOTATION_PREPARED: OWNER, CANCELLED: OWNER },
  QUOTATION_PREPARED: { QUOTATION_SENT: OWNER, CANCELLED: OWNER },
  // WF-03: a customer who rejects the quotation may close the case; the cause is recorded.
  QUOTATION_SENT: { NEGOTIATION: ["customer"], AWAITING_ADVANCE: ["customer"], CANCELLED: ["owner", "customer"] },
  NEGOTIATION: { QUOTATION_PREPARED: OWNER, CANCELLED: OWNER },
  AWAITING_ADVANCE: { CONFIRMED: OWNER, CANCELLED: OWNER },
  CONFIRMED: { VENDOR_ASSIGNED: SETTLE, CANCELLED: OWNER },
  VENDOR_ASSIGNED: { PREPARATION: WORK, CANCELLED: OWNER },
  PREPARATION: { IN_PROGRESS: WORK, CANCELLED: OWNER },
  IN_PROGRESS: { COMPLETED: OWNER, CANCELLED: OWNER },
  COMPLETED: {},
  CANCELLED: { REFUND_PENDING: SETTLE },
  REFUND_PENDING: { REFUNDED: SETTLE },
  REFUNDED: {},
};

/** Moves this person may make from this status, before their conditions are checked. For showing buttons. */
export function allowedBookingMoves(from: BookingStatus, actor: BookingActor): BookingStatus[] {
  return BOOKING_STATUSES.filter((to) => TRANSITIONS[from][to]?.includes(actor));
}

export function canCancel(status: BookingStatus): boolean {
  return TRANSITIONS[status].CANCELLED !== undefined;
}

/** Stages that only make sense once the customer accepted a price (a snapshot exists). */
const NEEDS_ACCEPTED_PRICE: ReadonlySet<BookingStatus> = new Set([
  "AWAITING_ADVANCE",
  "CONFIRMED",
  "VENDOR_ASSIGNED",
  "PREPARATION",
  "IN_PROGRESS",
  "COMPLETED",
]);

export interface ServiceFact {
  /** False for services handled in-house (WF-05). */
  needsVendor: boolean;
  /** Status of the assignment that covers this service, or null when there is none. */
  assignmentStatus: AssignmentStatus | null;
}

/** Every service that needs a vendor has one who took the job. True when no service needs one. */
export function allVendorsAccepted(services: readonly ServiceFact[]): boolean {
  return services.every((s) => !s.needsVendor || (s.assignmentStatus !== null && isAcceptedAssignment(s.assignmentStatus)));
}

/**
 * What the service must look up for the moves that have a condition. A missing fact is a mistake in
 * the calling code and throws a TypeError; it is never treated as "fine".
 */
export interface BookingFacts {
  /** Quotation Sent → Awaiting Advance (WF-04). */
  quotationExpired?: boolean;
  /** Awaiting Advance → Confirmed. `requiredPaise: null` means it was never set. */
  advance?: { requiredPaise: Paise | null; verifiedPaise: Paise };
  /** Confirmed → Vendor Assigned. */
  services?: readonly ServiceFact[];
  /** Cancelled → Refund Pending → Refunded: `owedToCustomer()` from core/finance. */
  owedToCustomerPaise?: Paise;
  /** Corrections only: the booking has an accepted snapshot. */
  hasAcceptedPrice?: boolean;
}

export interface BookingMoveRequest {
  from: BookingStatus;
  to: BookingStatus;
  actor: BookingActor;
  facts?: BookingFacts;
  /** Needed for cancelling, for a correction, and to confirm without the full advance. */
  reason?: string;
  /** The owner corrects a wrong status (WF-01): any stage, always with a reason. */
  correction?: boolean;
}

/** A move that is allowed. Store it as the `statusHistory` row (WF-02), adding who and when. */
export interface BookingMove {
  from: BookingStatus;
  to: BookingStatus;
  actor: BookingActor;
  reason: string | null;
  isCorrection: boolean;
  /** The owner confirmed without the full advance; write this to the audit log. */
  advanceOverridden: boolean;
  /** Why it was closed, when the move itself says so. */
  cause: "quotation_rejected" | null;
}

/** Checks one move. Returns it when allowed; otherwise throws ILLEGAL_TRANSITION with a clear message. */
export function moveBooking(request: BookingMoveRequest): BookingMove {
  const { from, to, actor, facts = {} } = request;
  const reason = request.reason?.trim() || null;
  const move: BookingMove = {
    from,
    to,
    actor,
    reason,
    isCorrection: request.correction === true,
    advanceOverridden: false,
    cause: null,
  };

  if (move.isCorrection) {
    if (actor !== "owner" || from === to || from === "DRAFT" || to === "DRAFT") throw refuse();
    if (!reason) throw refuse("reasonNeeded");
    if (NEEDS_ACCEPTED_PRICE.has(to) && !known(facts.hasAcceptedPrice, "hasAcceptedPrice")) {
      throw refuse("priceNotAccepted");
    }
    return move;
  }

  if (!TRANSITIONS[from][to]?.includes(actor)) throw refuse();

  switch (to) {
    case "AWAITING_ADVANCE":
      if (known(facts.quotationExpired, "quotationExpired")) throw refuse("quotationExpired");
      break;
    case "CONFIRMED": {
      const { requiredPaise, verifiedPaise } = known(facts.advance, "advance");
      if (requiredPaise === null || verifiedPaise < requiredPaise) {
        if (!reason) throw refuse("advanceMissing");
        move.advanceOverridden = true;
      }
      break;
    }
    case "VENDOR_ASSIGNED":
      if (!allVendorsAccepted(known(facts.services, "services"))) throw refuse("vendorsMissing");
      break;
    case "CANCELLED":
      if (!reason) throw refuse("reasonNeeded");
      if (actor === "customer") move.cause = "quotation_rejected";
      break;
    case "REFUND_PENDING":
      if (known(facts.owedToCustomerPaise, "owedToCustomerPaise") <= 0) throw refuse("nothingOwed");
      break;
    case "REFUNDED":
      if (known(facts.owedToCustomerPaise, "owedToCustomerPaise") > 0) throw refuse("stillOwed");
      break;
  }
  return move;
}

type Refusal =
  | "reasonNeeded"
  | "priceNotAccepted"
  | "quotationExpired"
  | "advanceMissing"
  | "vendorsMissing"
  | "nothingOwed"
  | "stillOwed";

/** Without a named refusal the general "this step is not possible right now" message is shown. */
function refuse(why?: Refusal): AppError {
  return new AppError("ILLEGAL_TRANSITION", why ? { messageKey: `workflow.errors.${why}` } : {});
}

function known<T>(fact: T | undefined, name: string): T {
  if (fact === undefined) throw new TypeError(`moveBooking needs the fact "${name}" for this move`);
  return fact;
}
