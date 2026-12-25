import type { Role } from "./permissions";

/**
 * Every notification the app sends (§17.1). A type is listed only once something really sends it;
 * later phases add enquiries, quotations, bookings, payments and reminders here.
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
