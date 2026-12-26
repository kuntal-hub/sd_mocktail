import type { Role } from "./permissions";

/**
 * Every notification the app sends (§17.1). A type is listed only once something really sends it.
 * The wording lives in messages/<locale>/notifications.json and the owner may change it.
 */
export type NotificationGroup = "updates" | "reminders";

interface NotificationDefinition {
  to: Role;
  /** Words the text may use, written as {name}. */
  params: readonly string[];
  /** Whether an email goes out too, until the owner decides otherwise. */
  email: boolean;
  group: NotificationGroup;
}

export const NOTIFICATIONS = {
  newCustomer: { to: "owner", params: ["name"], email: false, group: "updates" },
  newVendor: { to: "owner", params: ["business", "name"], email: true, group: "updates" },
  newEnquiry: { to: "owner", params: ["number", "name", "event"], email: true, group: "updates" },
  newMessage: { to: "owner", params: ["name"], email: true, group: "updates" },
  deletionRequest: { to: "owner", params: ["name"], email: true, group: "updates" },
  ratesSent: { to: "owner", params: ["business"], email: false, group: "updates" },
  servicesSent: { to: "owner", params: ["business"], email: false, group: "updates" },
  photosSent: { to: "owner", params: ["business"], email: false, group: "updates" },
  vendorApproved: { to: "vendor", params: ["business"], email: true, group: "updates" },
  vendorRejected: { to: "vendor", params: ["business", "reason"], email: true, group: "updates" },
  vendorSuspended: { to: "vendor", params: ["business", "reason"], email: true, group: "updates" },
  rateApproved: { to: "vendor", params: ["rate"], email: false, group: "updates" },
  rateRejected: { to: "vendor", params: ["rate", "reason"], email: true, group: "updates" },
  servicesApproved: { to: "vendor", params: ["business"], email: false, group: "updates" },
  servicesRejected: { to: "vendor", params: ["business", "reason"], email: true, group: "updates" },
  photoApproved: { to: "vendor", params: ["business"], email: false, group: "updates" },
  photoRejected: { to: "vendor", params: ["business", "reason"], email: true, group: "updates" },
  enquirySubmitted: { to: "customer", params: ["number", "event"], email: true, group: "updates" },
  quotationReady: { to: "customer", params: ["number", "event", "until"], email: true, group: "updates" },
  quotationRevised: { to: "customer", params: ["number", "event", "until"], email: true, group: "updates" },
  advanceReceived: { to: "customer", params: ["number", "amount"], email: true, group: "updates" },
  paymentRejected: { to: "customer", params: ["number", "amount", "reason"], email: true, group: "updates" },
  refundSent: { to: "customer", params: ["number", "amount"], email: true, group: "updates" },
  priceReduced: { to: "customer", params: ["number", "amount"], email: true, group: "updates" },
  paymentDue: { to: "customer", params: ["number", "event", "date", "amount"], email: true, group: "reminders" },
  bookingConfirmed: { to: "customer", params: ["number", "event", "date"], email: true, group: "updates" },
  teamReady: { to: "customer", params: ["number", "event"], email: false, group: "updates" },
  eventProgress: { to: "customer", params: ["event", "update"], email: false, group: "updates" },
  eventReminder: { to: "customer", params: ["number", "event", "date"], email: true, group: "reminders" },
  eventCompleted: { to: "customer", params: ["number", "event"], email: false, group: "updates" },
  bookingCancelled: { to: "customer", params: ["number", "event", "charge"], email: true, group: "updates" },
  cancellationDeclined: { to: "customer", params: ["number", "note"], email: true, group: "updates" },
  changeDeclined: { to: "customer", params: ["number", "note"], email: true, group: "updates" },
  familyJoined: { to: "customer", params: ["name", "event"], email: true, group: "updates" },
  dishSuggested: { to: "customer", params: ["name", "event", "dish"], email: false, group: "updates" },
  suggestionAccepted: { to: "customer", params: ["event", "dish"], email: false, group: "updates" },
  suggestionDeclined: { to: "customer", params: ["event", "dish"], email: false, group: "updates" },
  taskAssigned: { to: "customer", params: ["name", "task", "event"], email: false, group: "updates" },
  reviewRequest: { to: "customer", params: ["number", "event"], email: true, group: "reminders" },
  newReview: { to: "owner", params: ["name", "number", "rating"], email: true, group: "updates" },
  tastingApproved: { to: "customer", params: ["date", "time"], email: true, group: "updates" },
  tastingProposed: { to: "customer", params: ["date", "time"], email: true, group: "updates" },
  tastingDeclined: { to: "customer", params: ["date", "reason"], email: true, group: "updates" },
  tastingReminder: { to: "customer", params: ["date", "time"], email: true, group: "reminders" },
  tastingRequested: { to: "owner", params: ["name", "date", "time"], email: true, group: "updates" },
  tastingAccepted: { to: "owner", params: ["name", "date", "time"], email: true, group: "updates" },
  tastingCancelled: { to: "owner", params: ["name", "date", "time"], email: true, group: "updates" },
  newBooking: { to: "owner", params: ["number", "name", "event", "amount"], email: true, group: "updates" },
  paymentSubmitted: { to: "owner", params: ["number", "name", "amount"], email: true, group: "updates" },
  paymentOverdue: { to: "owner", params: ["number", "name", "event", "amount"], email: true, group: "reminders" },
  changesRequested: { to: "owner", params: ["number", "name", "note"], email: true, group: "updates" },
  guestCountChanged: { to: "owner", params: ["number", "name", "count"], email: true, group: "updates" },
  quotationRejected: { to: "owner", params: ["number", "name", "reason"], email: true, group: "updates" },
  renewalRequested: { to: "owner", params: ["number", "name"], email: true, group: "updates" },
  cancellationRequested: { to: "owner", params: ["number", "name", "reason"], email: true, group: "updates" },
  vendorAnswered: { to: "owner", params: ["business", "number", "answer"], email: true, group: "updates" },
  progressReported: { to: "owner", params: ["business", "number", "update"], email: false, group: "updates" },
  newAssignment: { to: "vendor", params: ["event", "date", "services"], email: true, group: "updates" },
  priceRevisionAsked: { to: "vendor", params: ["event", "date", "note"], email: true, group: "updates" },
  quoteApproved: { to: "vendor", params: ["event", "date", "amount"], email: true, group: "updates" },
  quoteDeclined: { to: "vendor", params: ["event", "date", "reason"], email: true, group: "updates" },
  jobConfirmed: { to: "vendor", params: ["event", "date"], email: true, group: "updates" },
  jobChanged: { to: "vendor", params: ["event", "date"], email: true, group: "updates" },
  assignmentCancelled: { to: "vendor", params: ["event", "date", "reason"], email: true, group: "updates" },
  vendorPaid: { to: "vendor", params: ["event", "date", "amount"], email: true, group: "updates" },
  jobReminder: { to: "vendor", params: ["event", "date", "place"], email: true, group: "reminders" },
} as const satisfies Record<string, NotificationDefinition>;

export type NotificationType = keyof typeof NOTIFICATIONS;
export const NOTIFICATION_TYPES = Object.keys(NOTIFICATIONS) as NotificationType[];

export function isNotificationType(value: unknown): value is NotificationType {
  return typeof value === "string" && Object.hasOwn(NOTIFICATIONS, value);
}

export type NotificationParams = Record<string, string>;

const PLACEHOLDER = /\{([A-Za-z]+)\}/g;

/** Puts the values into the text. A value that is missing leaves nothing behind, never "{name}". */
export function fillTemplate(text: string, params: NotificationParams): string {
  return text.replace(PLACEHOLDER, (_, name: string) => params[name] ?? "");
}

/** Placeholders the owner typed that this notification does not have. */
export function unknownPlaceholders(text: string, type: NotificationType): string[] {
  const allowed: readonly string[] = NOTIFICATIONS[type].params;
  return [...text.matchAll(PLACEHOLDER)].map((m) => m[1]!).filter((name) => !allowed.includes(name));
}
