import type { Types } from "mongoose";
import type { BusinessContext } from "@/lib/db/scoped";
import type { ActivityKind } from "./constants";
import { EventActivity } from "./model";

/** One line of the history of an event. Call it inside the transaction of the change. */
export async function logActivity(
  person: BusinessContext & { userId: Types.ObjectId; name: string },
  eventId: Types.ObjectId,
  kind: ActivityKind,
  about = "",
): Promise<void> {
  await EventActivity.create([
    { businessId: person.businessId, eventId, actorUserId: person.userId, actorName: person.name, kind, about: about.slice(0, 200), at: new Date() },
  ]);
}