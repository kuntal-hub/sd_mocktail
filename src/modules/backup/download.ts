import "server-only";
import { toLocalDate } from "@/core/dates";
import { isAppError } from "@/core/errors";
import { type OwnerActor, requireOwner } from "@/lib/auth/guards";
import { recordExport } from "./service";

const PRIVATE = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

/**
 * One file for the owner to save. Everyone else gets the same answer as for an address that does
 * not exist (SEC-02). The download is in the audit log before the first byte leaves.
 */
export async function ownerDownload(
  name: string,
  file: { mime: string; extension: string },
  build: (owner: OwnerActor) => Promise<BodyInit | null>,
): Promise<Response> {
  let owner: OwnerActor;
  try {
    owner = await requireOwner();
  } catch (error) {
    if (!isAppError(error)) throw error;
    return new Response(null, { status: error.code === "UNAUTHENTICATED" ? 401 : 404, headers: PRIVATE });
  }
  const body = await build(owner);
  if (body === null) return new Response(null, { status: 404, headers: PRIVATE });
  await recordExport(owner, name);
  return new Response(body, {
    headers: {
      ...PRIVATE,
      "Content-Type": file.mime,
      "Content-Disposition": `attachment; filename="${name}-${toLocalDate()}.${file.extension}"`,
    },
  });
}
