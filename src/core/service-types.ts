/**
 * The 12 service categories the client fixed (SRV-01). Phase 3 seeds `serviceCategories` with these
 * keys as slugs, so a vendor's chosen services keep their meaning when the catalogue arrives (D-093).
 */
export const SERVICE_KEYS = [
  "catering",
  "decoration",
  "lighting",
  "photography-videography",
  "makeup-styling",
  "mocktail-beverage",
  "dj-sound",
  "tent-furniture",
  "flower-decoration",
  "hospitality-staff",
  "transport",
  "custom",
] as const;
export type ServiceKey = (typeof SERVICE_KEYS)[number];

export const VENDOR_STATUSES = ["pending", "approved", "rejected", "suspended"] as const;
export type VendorStatus = (typeof VENDOR_STATUSES)[number];

/** Which decisions the owner can take from each status (VEN-01). Rejecting and suspending need a reason. */
export const VENDOR_TRANSITIONS = {
  pending: ["approved", "rejected"],
  approved: ["suspended"],
  rejected: ["approved"],
  suspended: ["approved"],
} as const satisfies Record<VendorStatus, readonly VendorStatus[]>;
