import type { CateringType, ComponentKey } from "@/core/pricing";
import type { BookingStatus } from "@/core/workflow";
import type { Text2 } from "@/modules/catalog/dto";

/**
 * What a sent quotation says, word for word and to the paisa (§15.3). It is written once, when the
 * owner sends it, and never read from the catalogue again. Customers, the print page and shared links
 * get exactly this: costs, margins and the owner's notes are kept beside it, never in it (QT-04).
 */
export const LINE_GROUPS = ["package", "food", "serving", "catering", "decoration", "photography", "other", "addon", "transport", "discount", "tax", "rounding"] as const;
export type LineGroup = (typeof LINE_GROUPS)[number];

export interface DocumentLine {
  id: string;
  group: LineGroup;
  label: Text2;
  qty: number | null;
  unitPaise: number | null;
  amountPaise: number;
}

export interface QuotationDocument {
  business: { name: Text2; phone: string; email: string; address: Text2 };
  customer: { name: string; phone: string; email: string };
  event: { name: Text2; date: string | null; startTime: string | null; endTime: string | null; place: string; guests: number };
  catering: { type: CateringType; itemCount: number; perPlatePaise: number | null } | null;
  /** one entry for a place on the menu; more than one dish means they are served side by side */
  menu: Text2[][];
  included: ComponentKey[];
  /** services inside a package's price; they have no line of their own. Empty without a package. */
  packageServices?: Text2[];
  lines: DocumentLine[];
  totals: { grossPaise: number; discountPaise: number; taxPaise: number; totalPaise: number };
  /** the tax is inside the prices and shown as information */
  taxIncluded: Text2 | null;
  advancePaise: number;
  duePaise: number;
  terms: Text2;
  message: string;
}

export const REVISION_KINDS = ["initial", "revision", "change_order", "renewal"] as const;
export type RevisionKind = (typeof REVISION_KINDS)[number];

export const REVISION_STATUSES = ["draft", "sent", "accepted", "rejected", "changes_requested", "expired", "superseded", "discarded"] as const;
export type RevisionStatus = (typeof REVISION_STATUSES)[number];

/** A price is agreed and the event is not over: from here every change is a change order (IMP-07). */
export const AGREED: ReadonlySet<BookingStatus> = new Set(["AWAITING_ADVANCE", "CONFIRMED", "VENDOR_ASSIGNED", "PREPARATION", "IN_PROGRESS"]);

/** The booking still waits for the answer to this quotation; each one is answered once, also "send me a new one". */
export function waitsForAnswer(row: { kind: RevisionKind; status: RevisionStatus; respondedAt?: Date | null }, booking: BookingStatus): boolean {
  if (row.respondedAt || (row.status !== "sent" && row.status !== "expired")) return false;
  return row.kind === "change_order" ? AGREED.has(booking) : booking === "QUOTATION_SENT";
}

/** The status as it is today: a sent quotation past its last day has expired, whatever is stored (WF-04). */
export function statusToday(row: { status: RevisionStatus; validUntil?: string | null }, today: string): RevisionStatus {
  return row.status === "sent" && row.validUntil && today > row.validUntil ? "expired" : row.status;
}
