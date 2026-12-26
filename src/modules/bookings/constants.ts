import type { BookingStatus } from "@/core/workflow";

/** What a customer may ask to change after a price was accepted (IMP-07). */
export const CHANGE_KINDS = ["guest_count", "menu", "services", "other"] as const;
export type ChangeKind = (typeof CHANGE_KINDS)[number];

export const CHANGE_KIND_NAMES: Readonly<Record<ChangeKind, string>> = {
  guest_count: "Number of guests",
  menu: "Menu",
  services: "Services",
  other: "Something else",
};

/** From an accepted price until the event itself a customer may ask for a change (IMP-07). */
export const CHANGEABLE: ReadonlySet<BookingStatus> = new Set(["AWAITING_ADVANCE", "CONFIRMED", "VENDOR_ASSIGNED", "PREPARATION"]);
/** Before that, and until the event day, they may ask to cancel; the owner decides (D-038). */
export const CANCEL_REQUESTS: ReadonlySet<BookingStatus> = new Set([
  "ENQUIRY_SUBMITTED",
  "UNDER_REVIEW",
  "VENDOR_QUOTE_REQUESTED",
  "VENDOR_QUOTE_RECEIVED",
  "QUOTATION_PREPARED",
  "QUOTATION_SENT",
  "NEGOTIATION",
  ...CHANGEABLE,
]);

/** Who does a service (WF-05). Never shown to customers. */
export const FULFILMENT_NAMES = { in_house: "Our own team", vendor: "A vendor" } as const;