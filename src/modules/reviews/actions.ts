"use server";

import { type Result, toResult } from "@/core/result";
import { requireOwner } from "@/lib/auth/guards";
import { changed } from "@/lib/site-cache";
import { reviewFeatured, reviewVisibility, testimonialForm } from "./schema";
import { saveTestimonial, setReviewFeatured, setTestimonialShown } from "./service";

export async function saveTestimonialAction(input: unknown): Promise<Result<{ id: string }>> {
  const result = await toResult(async () => ({ id: await saveTestimonial(await requireOwner(), testimonialForm.parse(input)) }));
  if (result.ok) changed("reviews");
  return result;
}

export async function setTestimonialShownAction(input: unknown): Promise<Result<null>> {
  const result = await toResult(async () => {
    await setTestimonialShown(await requireOwner(), reviewVisibility.parse(input));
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
