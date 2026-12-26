import type { Types } from "mongoose";
import type { BusinessContext } from "@/lib/db/scoped";
import { EventTask } from "./model";

/* Called by the family module inside its own transactions. */

/** Somebody who left, was removed or may only look now: their tasks go back to nobody. */
export async function releaseTasks(ctx: BusinessContext, memberId: Types.ObjectId): Promise<void> {
  await EventTask.updateMany({ businessId: ctx.businessId, assigneeId: memberId }, { $set: { assigneeId: null }, $inc: { version: 1 } });
}

/** When personal details are removed (SEC-12): the tasks of their own events, and their name on those of others. */
export async function forgetTasks(ctx: BusinessContext, events: Types.ObjectId[], userId: Types.ObjectId | null): Promise<void> {
  await EventTask.deleteMany({ businessId: ctx.businessId, eventId: { $in: events } });
  if (!userId) return;
  await EventTask.updateMany({ businessId: ctx.businessId, doneBy: userId }, { $set: { doneBy: null, doneByName: "" } });
  await EventTask.updateMany({ businessId: ctx.businessId, createdBy: userId }, { $set: { createdBy: null } }, { overwriteImmutable: true });
}
