/**
 * Roles are fixed in code (ENT-02). Permissions say what a role may do in principle; services still
 * check ownership of every record (SEC-01). Hiding a button is never the protection.
 */

export const ROLES = ["customer", "vendor", "owner"] as const;
export type Role = (typeof ROLES)[number];

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export const PERMISSIONS = [
  // Customer: always limited to the customer's own records.
  "event.own.manage",
  "booking.own.read",
  "booking.own.request_change",
  "quotation.own.respond",
  "payment.own.submit",
  "review.own.write",
  "family.own.invite",
  // Vendor: limited to the vendor's own profile and assignments.
  "vendor.profile.own.manage",
  "assignment.own.respond",
  "assignment.own.track",
  "vendor_payment.own.read",
  // Owner: the whole business.
  "admin.access",
  "catalog.manage",
  "pricing.manage",
  "booking.manage",
  "quotation.manage",
  "payment.verify",
  "payment.void",
  "refund.manage",
  "expense.manage",
  "vendor.manage",
  "customer.manage",
  "finance.read",
  "partner.manage",
  "content.manage",
  "settings.manage",
  "export.run",
  "audit.read",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const CUSTOMER: readonly Permission[] = [
  "event.own.manage",
  "booking.own.read",
  "booking.own.request_change",
  "quotation.own.respond",
  "payment.own.submit",
  "review.own.write",
  "family.own.invite",
];

const VENDOR: readonly Permission[] = [
  "vendor.profile.own.manage",
  "assignment.own.respond",
  "assignment.own.track",
  "vendor_payment.own.read",
];

const OWNER: readonly Permission[] = PERMISSIONS.filter(
  (p) => !p.includes(".own."),
) as readonly Permission[];

export const ROLE_PERMISSIONS: Readonly<Record<Role, ReadonlySet<Permission>>> = {
  customer: new Set(CUSTOMER),
  vendor: new Set(VENDOR),
  owner: new Set(OWNER),
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].has(permission);
}

/** Areas of the app and which role may enter each one (requirements §1.2). */
export type Area = "account" | "vendor" | "admin";

const AREA_ROLE: Record<Area, Role> = {
  account: "customer",
  vendor: "vendor",
  admin: "owner",
};

export function canEnterArea(role: Role, area: Area): boolean {
  return AREA_ROLE[area] === role;
}

/** Where each role lands after signing in. */
export function homeAreaFor(role: Role): Area {
  return role === "customer" ? "account" : role === "vendor" ? "vendor" : "admin";
}
