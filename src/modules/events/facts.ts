import type { Types } from "mongoose";
import type { EventStage } from "@/core/guests";
import type { BookingStatus } from "@/core/workflow";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { CHANGEABLE } from "@/modules/bookings/constants";
import { Booking, type BookingDoc } from "@/modules/bookings/model";
import { type Text2, text2 } from "@/modules/catalog/dto";
import { EventType } from "@/modules/catalog/model";
import type { EventPlanDoc } from "./model";

/** What everyone with access to an event reads about it. Once there is a booking, the booking is right. */
export interface EventFacts {
  id: string;
  /** what the customer called it; "" when they gave it no name */
  name: string;
  eventType: Text2 | null;
  eventDate: string | null;
  startTime: string | null;
  endTime: string | null;
  place: string;
  /** 0 = not given yet */
  guests: number;
  stage: EventStage;
  bookingId: string | null;
}

export function eventStage(status: BookingStatus | null): EventStage {
  if (status === null || status === "DRAFT") return "draft";
  if (CHANGEABLE.has(status)) return "agreed";
  if (status === "IN_PROGRESS") return "running";
  if (status === "COMPLETED") return "over";
  return status === "CANCELLED" || status === "REFUND_PENDING" || status === "REFUNDED" ? "cancelled" : "asked";
}

export async function findPlanBooking(ctx: BusinessContext, event: Pick<EventPlanDoc, "bookingId">): Promise<BookingDoc | null> {
  return event.bookingId ? ((await scoped(Booking, ctx).findById(event.bookingId)) as BookingDoc | null) : null;
}

export async function eventFacts(ctx: BusinessContext, event: EventPlanDoc): Promise<EventFacts> {
  const booking = await findPlanBooking(ctx, event);
  const typeId: Types.ObjectId | null | undefined = booking ? booking.eventTypeId : event.details.eventTypeId;
  const type = typeId ? await scoped(EventType, ctx, { includeArchived: true }).findById(typeId) : null;
  const { details } = event;
  const own = [details.venue, details.place].filter(Boolean).join(", ");
  return {
    id: event._id.toHexString(),
    name: event.title,
    eventType: type ? text2(type.name) : booking?.eventName?.en ? text2(booking.eventName) : null,
    eventDate: (booking ? booking.eventDate : details.eventDate) ?? null,
    startTime: (booking ? booking.startTime : details.startTime) ?? null,
    endTime: (booking ? booking.endTime : details.endTime) ?? null,
    place: booking ? booking.place : own,
    guests: (booking ? booking.guestCount : details.guestCount) ?? 0,
    stage: eventStage(booking?.status ?? null),
    bookingId: booking?._id.toHexString() ?? null,
  };
}