"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { type Result, toResult } from "@/core/result";
import { getActor, requireOwner } from "@/lib/auth/guards";
import { requestInfo } from "@/lib/auth/request";
import { enforceRateLimit, type RateLimitName } from "@/lib/rate-limit";
import { getBusinessContext } from "@/modules/business/queries";
import { findCustomerIdByUser } from "@/modules/customers/queries";
import { contactForm, messageStatus, ownerEnquiryForm, quickQuoteForm } from "./schema";
import { recordEnquiry, type Sender, setMessageStatus, submitContactMessage, submitQuickQuote } from "./service";

/** Per address, and per phone number, so changing one of the two does not reset the count (PUB-20). */
async function limit(name: RateLimitName, phone: string): Promise<string | null> {
  const { ip } = requestInfo(await headers());
  if (ip) await enforceRateLimit(name, "ip", ip);
  await enforceRateLimit(name, "user", phone);
  return ip;
}

/** Open to everyone: a quick quote needs no account (PUB-14). A signed-in customer's request joins their account. */
export async function submitQuickQuoteAction(input: unknown): Promise<Result<{ number: string }>> {
  return toResult(async () => {
    const values = quickQuoteForm.parse(input);
    await limit("enquiry", values.phone);
    const actor = await getActor();
    let sender: Sender | null = null;
    if (actor?.role === "customer") {
      const customerId = await findCustomerIdByUser(actor, actor.userId);
      if (customerId) sender = { userId: actor.userId, customerId };
    }
    return { number: await submitQuickQuote(await getBusinessContext(), values, sender) };
  });
}

/** Open to everyone (PUB-11). */
export async function submitContactMessageAction(input: unknown): Promise<Result<null>> {
  return toResult(async () => {
    const values = contactForm.parse(input);
    const ip = await limit("contact", values.phone);
    await submitContactMessage(await getBusinessContext(), values, ip);
    return null;
  });
}

/** Returns the id of the booking case. */
export async function recordEnquiryAction(input: unknown): Promise<Result<string>> {
  return toResult(async () => recordEnquiry(await requireOwner(), ownerEnquiryForm.parse(input)));
}

export async function setMessageStatusAction(input: unknown): Promise<Result<null>> {
  const result = await toResult(async () => {
    const owner = await requireOwner();
    await setMessageStatus(owner, messageStatus.parse(input));
    return null;
  });
  if (result.ok) refresh();
  return result;
}
