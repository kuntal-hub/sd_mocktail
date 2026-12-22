/** Gallery sections, in page order; each has a heading in dev.gallery.sections. */
export const SECTION_KEYS = ["type", "buttons", "fields", "status", "overlays", "navigation", "data", "prices", "motion", "brand", "upload"] as const;
export type SectionKey = (typeof SECTION_KEYS)[number];
