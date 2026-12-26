import { StatusPill, type StatusTone } from "@/components/ui/badge";
import { BOOKING_STATUS_LABELS, type BookingStatus } from "@/core/workflow";

const TONE: Record<BookingStatus, StatusTone> = {
  DRAFT: "neutral",
  ENQUIRY_SUBMITTED: "warning",
  UNDER_REVIEW: "pending",
  VENDOR_QUOTE_REQUESTED: "info",
  VENDOR_QUOTE_RECEIVED: "pending",
  QUOTATION_PREPARED: "pending",
  QUOTATION_SENT: "info",
  NEGOTIATION: "pending",
  AWAITING_ADVANCE: "info",
  CONFIRMED: "success",
  VENDOR_ASSIGNED: "success",
  PREPARATION: "success",
  IN_PROGRESS: "success",
  COMPLETED: "neutral",
  CANCELLED: "danger",
  REFUND_PENDING: "pending",
  REFUNDED: "neutral",
};

/** A booking's status for the owner. "pending" means it waits for the owner. */
export const CaseStatus = ({ status }: { status: BookingStatus }) => (
  <StatusPill tone={TONE[status]}>{BOOKING_STATUS_LABELS[status]}</StatusPill>
);
