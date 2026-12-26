"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { type Result, toResult } from "@/core/result";
import { objectIdString } from "@/core/validation";
import { type CustomerActor, requireCustomer } from "@/lib/auth/guards";
import { enforceRateLimit } from "@/lib/rate-limit";
import { planForBooking } from "@/modules/events/service";
import { commentForm, detailsForm, inviteForm, inviteRef, memberRef, permissionForm, sharedMenu, suggestionAnswer, suggestionForm } from "./schema";
import {
  acceptInvite,
  addComment,
  answerSuggestion,
  changeDetails,
  inviteMember,
  leaveEvent,
  removeComment,
  removeMember,
  setPermission,
  shareBudget,
  shareMenuWithFamily,
  suggestDish,
} from "./service";

/* Planning together. What this person may do with this event is decided in the service, every time. */

async function work<T>(run: (person: CustomerActor) => Promise<T>, limit: "draftSave" | "shareCreate" = "draftSave"): Promise<Result<T>> {
  const result = await toResult(async () => {
    const person = await requireCustomer();
    await enforceRateLimit(limit, "user", person.userId.toHexString());
    return run(person);
  });
  if (result.ok) refresh();
  return result;
}

export async function inviteMemberAction(input: unknown): Promise<Result<{ url: string }>> {
  return work((person) => inviteMember(person, inviteForm.parse(input)), "shareCreate");
}
export async function acceptInviteAction(invite: unknown): Promise<Result<{ eventId: string }>> {
  return work(async (person) => ({ eventId: await acceptInvite(person, inviteRef.parse(invite)) }));
}
export async function setPermissionAction(input: unknown): Promise<Result<void>> {
  return work((person) => {
    const { eventId, id, permission } = permissionForm.parse(input);
    return setPermission(person, eventId, id, permission);
  });
}
export async function removeMemberAction(input: unknown): Promise<Result<void>> {
  return work((person) => {
    const { eventId, id } = memberRef.parse(input);
    return removeMember(person, eventId, id);
  });
}
export async function leaveEventAction(eventId: unknown): Promise<Result<void>> {
  return toResult(async () => leaveEvent(await requireCustomer(), objectIdString.parse(eventId)));
}
export async function shareBudgetAction(eventId: unknown, shared: unknown): Promise<Result<void>> {
  return work((person) => shareBudget(person, objectIdString.parse(eventId), z.boolean().parse(shared)));
}
export async function shareMenuWithFamilyAction(input: unknown): Promise<Result<void>> {
  return work((person) => {
    const { eventId, menuId, shared } = sharedMenu.parse(input);
    return shareMenuWithFamily(person, eventId, menuId, shared);
  });
}
export async function addCommentAction(input: unknown): Promise<Result<void>> {
  return work((person) => {
    const { eventId, body } = commentForm.parse(input);
    return addComment(person, eventId, body);
  });
}
export async function removeCommentAction(input: unknown): Promise<Result<void>> {
  return work((person) => {
    const { eventId, id } = memberRef.parse(input);
    return removeComment(person, eventId, id);
  });
}
export async function suggestDishAction(input: unknown): Promise<Result<void>> {
  return work((person) => {
    const { eventId, menuItemId, body } = suggestionForm.parse(input);
    return suggestDish(person, eventId, menuItemId, body);
  });
}
export async function answerSuggestionAction(input: unknown): Promise<Result<{ onMenu: boolean }>> {
  return work((person) => {
    const { eventId, id, accept } = suggestionAnswer.parse(input);
    return answerSuggestion(person, eventId, id, accept);
  });
}
export async function changeDetailsAction(input: unknown): Promise<Result<void>> {
  return work((person) => changeDetails(person, detailsForm.parse(input)));
}
/** Opens guests, plan and family of a booking; makes the empty plan behind it the first time. */
export async function openBookingEventAction(bookingId: unknown): Promise<Result<{ eventId: string }>> {
  return toResult(async () => ({ eventId: await planForBooking(await requireCustomer(), objectIdString.parse(bookingId)) }));
}