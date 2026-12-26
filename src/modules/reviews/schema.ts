import { z } from "zod";
import { isLocalDate, toLocalDate } from "@/core/dates";
import { MAX_REVIEW_PHOTOS } from "@/core/reviews";
import { objectIdString, recordId, requiredText, version } from "@/core/validation";

const rating = z.number("validation.required").int("validation.required").min(1, "validation.required").max(5, "validation.required");

/** A customer's review of their completed booking (REV-01). */
export const reviewForm = z.object({
  bookingId: objectIdString,
  overall: rating,
  services: z
    .array(z.object({ categoryId: objectIdString, rating }))
    .max(30)
    .refine((list) => new Set(list.map((s) => s.categoryId)).size === list.length),
  text: requiredText(1500),
  name: requiredText(100),
  photoIds: z.array(objectIdString).max(MAX_REVIEW_PHOTOS),
});
export type ReviewInput = z.output<typeof reviewForm>;

/** A testimonial someone gave the owner outside the app (REV-03): name, date and permission are required. */
export const testimonialForm = z.object({
  id: recordId,
  name: requiredText(100),
  date: z
    .string()
    .refine(isLocalDate, "validation.date")
    .refine((v) => v <= toLocalDate(new Date()), "validation.date"),
  eventTypeId: recordId,
  text: requiredText(1500),
  locale: z.enum(["en", "bn"]),
  permissionNote: requiredText(300),
  permission: z.literal(true, "validation.required"),
  version,
});
export type TestimonialFormValues = Omit<z.input<typeof testimonialForm>, "permission"> & { permission: boolean };
export type TestimonialInput = z.output<typeof testimonialForm>;

export const reviewVisibility = z.object({ id: objectIdString, show: z.boolean(), reason: z.string().trim().max(500).default(""), version });
export const reviewReply = z.object({ id: objectIdString, text: z.string().trim().max(1000), version });
export const reviewFeatured = z.object({ id: objectIdString, featured: z.boolean(), version });
