import { refresh, updateTag } from "next/cache";

import type { PublicTag } from "@/lib/db/public-cache";

/**
 * Call from a server action after a successful save of public data. Cached public reads name their
 * tags with `publicCache()`; this makes the website show the change at once (ARCHITECTURE §7).
 */
export function changed(...tags: PublicTag[]): void {
  for (const tag of tags) updateTag(tag);
  refresh();
}
