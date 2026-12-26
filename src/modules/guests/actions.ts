"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { type Result, toResult } from "@/core/result";
import { objectIdString } from "@/core/validation";
import { type CustomerActor, requireCustomer } from "@/lib/auth/guards";
import { requestInfo } from "@/lib/auth/request";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getBusinessContext } from "@/modules/business/queries";
import { type CardReplies, cardReplies } from "./card";
import { checkInCount, guestForm, guestImport, guestRef, openReplyName, replyForm } from "./schema";
import {
  addGuests,
  answerInvitation,
  checkInGuest,
  makeInvitationLink,
  removeGuest,
  saveGuest,
  shareGuestLink,
  stopInvitationLink,
  takeConfirmedCount,
  writeDownReply,
} from "./service";
import { replyUrl } from "./token";

/* The guest list. Which event, and whether this person may change it, is checked in the service every time. */

async function work<T>(run: (person: CustomerActor) => Promise<T>): Promise<Result<T>> {
  const result = await toResult(async () => {
    const person = await requireCustomer();
    await enforceRateLimit("draftSave", "user", person.userId.toHexString());
    return run(person);
  });
  if (result.ok) refresh();
  return result;
}

export async function saveGuestAction(input: unknown): Promise<Result<void>> {
  return work((person) => saveGuest(person, guestForm.parse(input)));
}
export async function importGuestsAction(input: unknown): Promise<Result<{ added: number; skipped: number }>> {
  return work((person) => {
    const { eventId, guests } = guestImport.parse(input);
    return addGuests(person, eventId, guests);
  });
}
export async function removeGuestAction(input: unknown): Promise<Result<void>> {
  return work((person) => {
    const { eventId, id } = guestRef.parse(input);
    return removeGuest(person, eventId, id);
  });
}
export async function shareGuestLinkAction(input: unknown): Promise<Result<{ url: string }>> {
  return work(async (person) => {
    const { eventId, id } = guestRef.parse(input);
    return { url: await shareGuestLink(person, eventId, id) };
  });
}
export async function writeDownReplyAction(ref: unknown, reply: unknown): Promise<Result<void>> {
  return work((person) => {
    const { eventId, id } = guestRef.parse(ref);
    return writeDownReply(person, eventId, id, reply === null ? null : replyForm.parse(reply));
  });
}
export async function checkInGuestAction(ref: unknown, count: unknown): Promise<Result<void>> {
  return work((person) => {
    const { eventId, id } = guestRef.parse(ref);
    return checkInGuest(person, eventId, id, checkInCount.parse(count));
  });
}
export async function invitationLinkAction(eventId: unknown, renew: unknown): Promise<Result<{ url: string }>> {
  return work(async (person) => ({
    url: replyUrl(person.locale, await makeInvitationLink(person, objectIdString.parse(eventId), renew === true)),
  }));
}
/** The same address in both languages with its QR code, as it stands on an invitation card. */
export async function cardReplyAction(eventId: unknown): Promise<Result<CardReplies>> {
  return toResult(async () => {
    const person = await requireCustomer();
    await enforceRateLimit("draftSave", "user", person.userId.toHexString());
    const token = await makeInvitationLink(person, objectIdString.parse(eventId), false);
    return cardReplies((locale) => replyUrl(locale, token));
  });
}
export async function stopInvitationLinkAction(eventId: unknown): Promise<Result<void>> {
  return work((person) => stopInvitationLink(person, objectIdString.parse(eventId)));
}
export async function confirmedCountAction(eventId: unknown, shown: unknown): Promise<Result<"update_draft" | "tell_owner" | "ask_change">> {
  return work((person) => takeConfirmedCount(person, objectIdString.parse(eventId), z.number().int().positive().parse(shown)));
}

/** From the guest's own page: no login, so the private address is the only key (§14.6). */
export async function answerInvitationAction(token: unknown, name: unknown, input: unknown): Promise<Result<{ token: string | null }>> {
  return toResult(async () => {
    await enforceRateLimit("rsvp", "ip", requestInfo(await headers()).ip ?? "unknown");
    const reply = replyForm.parse(input);
    const who = name === null ? "" : openReplyName.parse(name);
    return answerInvitation(await getBusinessContext(), z.string().max(100).parse(token), who, reply);
  });
}