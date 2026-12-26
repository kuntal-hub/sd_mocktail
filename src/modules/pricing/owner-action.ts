import { type Result, toResult } from "@/core/result";
import { type OwnerActor, requireOwner } from "@/lib/auth/guards";
import type { PublicTag } from "@/lib/db/public-cache";
import { changed } from "@/lib/site-cache";

/** Runs an owner's change; when it worked, visitors and the open page get the new data at once. */
export async function ownerAction<T>(tags: PublicTag[], work: (owner: OwnerActor) => Promise<T>): Promise<Result<T>> {
  const result = await toResult(async () => work(await requireOwner()));
  if (result.ok) changed(...tags);
  return result;
}
