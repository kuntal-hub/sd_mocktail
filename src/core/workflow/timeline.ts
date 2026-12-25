import type { BookingStatus } from "./booking";

/**
 * The simplified timeline customers see (WF-02). It never mentions vendors, their quotations or the
 * owner's internal steps. Titles are `workflow.timeline.<step>` in messages.
 */
export const TIMELINE_STEPS = [
  "received",
  "preparing_quotation",
  "quotation_ready",
  "advance_due",
  "confirmed",
  "preparation",
  "event_day",
  "completed",
] as const;
/** The end of a booking that did not happen. */
export const CLOSING_STEPS = ["cancelled", "refund_pending", "refunded"] as const;
export type CustomerStep = (typeof TIMELINE_STEPS)[number] | (typeof CLOSING_STEPS)[number];

const STEP: Readonly<Record<BookingStatus, CustomerStep | null>> = {
  DRAFT: null, // not sent yet
  ENQUIRY_SUBMITTED: "received",
  UNDER_REVIEW: "preparing_quotation",
  VENDOR_QUOTE_REQUESTED: "preparing_quotation",
  VENDOR_QUOTE_RECEIVED: "preparing_quotation",
  QUOTATION_PREPARED: "preparing_quotation",
  QUOTATION_SENT: "quotation_ready",
  NEGOTIATION: "preparing_quotation", // we are working on the changes they asked for
  AWAITING_ADVANCE: "advance_due",
  CONFIRMED: "confirmed",
  VENDOR_ASSIGNED: "confirmed",
  PREPARATION: "preparation",
  IN_PROGRESS: "event_day",
  COMPLETED: "completed",
  CANCELLED: "cancelled",
  REFUND_PENDING: "refund_pending",
  REFUNDED: "refunded",
};

export function customerStep(status: BookingStatus): CustomerStep | null {
  return STEP[status];
}

export interface TimelineItem {
  step: CustomerStep;
  state: "done" | "current" | "upcoming";
  /** When the booking first reached this step; null when it has not, or was not recorded. */
  at: Date | null;
}

/**
 * The timeline for one booking from its status history (oldest first). An ongoing booking shows every
 * step, reached or not. A cancelled one shows what really happened, then how it was closed.
 */
export function customerTimeline(
  status: BookingStatus,
  history: readonly { to: BookingStatus; at: Date }[],
): TimelineItem[] {
  const current = STEP[status];
  if (current === null) return [];
  const reached = new Map<CustomerStep, Date>();
  for (const row of history) {
    const step = STEP[row.to];
    if (step && !reached.has(step)) reached.set(step, row.at);
  }
  const at = (step: CustomerStep) => reached.get(step) ?? null;

  const closing = (CLOSING_STEPS as readonly CustomerStep[]).indexOf(current);
  if (closing >= 0) {
    const before = TIMELINE_STEPS.filter((step) => reached.has(step));
    return [
      ...before.map((step) => ({ step, state: "done" as const, at: at(step) })),
      ...CLOSING_STEPS.slice(0, closing + 1).map((step, i) => ({
        step,
        state: i === closing ? ("current" as const) : ("done" as const),
        at: at(step),
      })),
    ];
  }

  const position = (TIMELINE_STEPS as readonly CustomerStep[]).indexOf(current);
  return TIMELINE_STEPS.map((step, i) => ({
    step,
    state: i < position ? "done" : i > position ? "upcoming" : current === "completed" ? "done" : "current",
    // After going back (a revised quotation), later steps are ahead again and show no time.
    at: i <= position ? at(step) : null,
  }));
}
