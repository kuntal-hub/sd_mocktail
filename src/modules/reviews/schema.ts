import { z } from "zod";
import { isLocalDate, toLocalDate } from "@/core/dates";
import { objectIdString, recordId, requiredText, version } from "@/core/validation";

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

export const reviewVisibility = z.object({ id: objectIdString, show: z.boolean(), version });
export const reviewFeatured = z.object({ id: objectIdString, featured: z.boolean(), version });
