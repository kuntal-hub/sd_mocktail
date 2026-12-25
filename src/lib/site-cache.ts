import { refresh, updateTag } from "next/cache";

/**
 * Names for the cached public data (ARCHITECTURE §7). A public read is tagged with one of these; every
 * owner action that changes such data calls `changed()` with its tag, so the website shows it at once.
 */
export type SiteTag = "business" | "site" | "catalog" | "themes" | "gallery" | "reviews" | "zones";

/** Call from a server action after a successful save. */
export function changed(...tags: SiteTag[]): void {
  for (const tag of tags) updateTag(tag);
  refresh();
}
