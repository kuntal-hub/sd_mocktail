/** PKG-01 */
export const PACKAGE_CATEGORIES = ["basic", "classic", "premium", "luxury", "custom"] as const;
export type PackageCategory = (typeof PACKAGE_CATEGORIES)[number];

/** draft: never offered yet. inactive: taken off the website for a while. Customers see only active ones. */
export const PACKAGE_STATUSES = ["draft", "active", "inactive", "archived"] as const;
export type PackageStatus = (typeof PACKAGE_STATUSES)[number];

/** The parts a customer may change (PKG-04). `services` covers catering extras as well. */
export const PACKAGE_PARTS = ["menu", "premium", "cateringType", "guests", "services", "decorationTheme"] as const;
export type PackagePart = (typeof PACKAGE_PARTS)[number];

export const MAX_PACKAGE_IMAGES = 8;
