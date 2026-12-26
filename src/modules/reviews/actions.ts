"use server";

import { refresh } from "next/cache";
import { type Result, toResult } from "@/core/result";
import { requireCustomer, requireOwner } from "@/lib/auth/guards";
import { enforceRateLimit } from "@/lib/rate-limit";
import { changed } from "@/lib/site-cache";
import { submitReview } from "./customer-service";
import { reviewFeatured, reviewForm, reviewReply, reviewVisibility, testimonialForm } from "./schema";
import { replyToReview, saveTestimonial, setReviewFeatured, setReviewShown } from "./service";

/** Nothing public changes yet: the owner reads it first. */
export async function submitReviewAction(input: unknown): Promise<Result<null>> {
  const result = await toResult(async () => {
    const customer = await requireCustomer();
    await enforceRateLimit("shareCreate", "user", customer.userId.toHexString());
    await submitReview(customer, reviewForm.parse(input));
    return null;
  });
  if (result.ok) refresh();
  return result;
}

export async function saveTestimonialAction(input: unknown): Promise<Result<{ id: string }>> {
  const result = await toResult(async () => ({ id: await saveTestimonial(await requireOwner(), testimonialForm.parse(input)) }));
  if (result.ok) changed("reviews");
  return result;
}

export async function replyToReviewAction(input: unknown): Promise<Result<null>> {
  const result = await toResult(async () => {
    await replyToReview(await requireOwner(), reviewReply.parse(input));
    return null;
  });
  if (result.ok) changed("reviews");
  return result;
}

export async function setReviewShownAction(input: unknown): Promise<Result<null>> {
  const result = await toResult(async () => {
    await setReviewShown(await requireOwner(), reviewVisibility.parse(input));
    return null;
  });
  if (result.ok) changed("reviews");
  return result;
}

export async function setReviewFeaturedAction(input: unknown): Promise<Result<null>> {
  const result = await toResult(async () => {
    await setReviewFeatured(await requireOwner(), reviewFeatured.parse(input));
    return null;
  });
  if (result.ok) changed("reviews");
  return result;
}
