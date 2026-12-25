/** The six theme collections (§14.8) and the parts of a venue their ideas cover. Safe for the browser. */
export const THEME_SLUGS = ["bengali-traditional", "royal", "floral", "minimal", "modern", "rustic"] as const;
export type ThemeSlug = (typeof THEME_SLUGS)[number];

export const DECOR_AREAS = ["entrance", "stage", "seating", "tables", "lighting", "flowers"] as const;
export type DecorArea = (typeof DECOR_AREAS)[number];

export const PALETTE_SIZE = 5;
