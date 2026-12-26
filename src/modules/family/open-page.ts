import "server-only";
import { notFound } from "next/navigation";
import { isAppError } from "@/core/errors";
import { allows, type EventLevel } from "@/core/family";
import type { CustomerActor } from "@/lib/auth/guards";
import { customerPage } from "@/lib/auth/page-guards";
import { type OpenedEvent, readEvent } from "./queries";

/** For the pages of an event: the person who asks, and the event as they may see it. Anyone else reads "not found". */
export async function eventPage(eventId: string, needs: EventLevel = "view"): Promise<OpenedEvent & { person: CustomerActor }> {
  const person = await customerPage();
  const opened = await readEvent(person, eventId).catch((error: unknown) => {
    if (isAppError(error)) notFound();
    throw error;
  });
  if (!allows(opened.level, needs)) notFound();
  return { ...opened, person };
}