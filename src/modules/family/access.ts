import type { Types } from "mongoose";
import { AppError, notFound } from "@/core/errors";
import { allows, type EventLevel } from "@/core/family";
import { objectIdString } from "@/core/validation";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { EventPlan, type EventPlanDoc } from "@/modules/events/model";
import { FamilyMember } from "./model";

/** A signed-in customer. Being a customer gives no right to any event: that is decided here. */
export type Person = BusinessContext & { userId: Types.ObjectId; customerId: Types.ObjectId; name: string; locale: "en" | "bn" };

export interface EventAccess {
  event: EventPlanDoc;
  level: EventLevel;
  /** the budget, the price and what is paid: the host always, the others only when the host shares it */
  money: boolean;
}

/**
 * The one door to an event for its host and the people invited to it (SEC-02, §14.11). Every page and
 * every action of guests, plan and family goes through it. Someone without any access, and someone who
 * was removed, gets NOT_FOUND; a member whose permission is too low gets FORBIDDEN.
 */
export async function openEvent(person: Person, eventId: string, needs: EventLevel): Promise<EventAccess> {
  if (!objectIdString.safeParse(eventId).success) throw notFound();
  await connectDb();
  const event = await scoped(EventPlan, person).findOne({ _id: eventId, status: { $ne: "archived" } });
  if (!event) throw notFound();
  if (event.customerId.equals(person.customerId)) return { event, level: "host", money: true };
  const member = await scoped(FamilyMember, person).findOne({ eventId: event._id, userId: person.userId, status: "active" });
  if (!member) throw notFound();
  if (!allows(member.permission, needs)) throw new AppError("FORBIDDEN");
  return { event, level: member.permission, money: event.sharedBudget };
}
