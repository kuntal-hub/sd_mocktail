import { refresh, revalidateTag, updateTag } from "next/cache";
import { after } from "next/server";
import type { PublicTag } from "@/lib/db/public-cache";

/** A page that was being made during a change is surely finished by then. */
const AGAIN_MS = 5_000;

/**
 * Call from a server action after a successful save of public data. Cached public reads name their
 * tags with `publicCache()`; this makes the website show the change at once (ARCHITECTURE §7).
 *
 * The second round repairs a gap in Next.js: a stored page is dated by the moment it was finished, not
 * begun. One that a visitor asked for just before the change and that was finished just after it holds
 * the old data, counts as new, and would stay for a day (D-126).
 */
export function changed(...tags: PublicTag[]): void {
  for (const tag of tags) updateTag(tag);
  refresh();
  if (!process.env.NEXT_RUNTIME) return; // tests call actions outside a request
  after(async () => {
    await new Promise((done) => setTimeout(done, AGAIN_MS));
    for (const tag of tags) revalidateTag(tag, { expire: 0 });
  });
}
