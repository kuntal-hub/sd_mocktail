import { z } from "zod";
import { NOTIFICATION_TYPES, unknownPlaceholders } from "@/core/notifications";

const wording = (max: number) => z.string().trim().max(max, "validation.tooLong");

/** The owner's wording for one notification. An empty field keeps the standard text. */
export const templateForm = z
  .object({
    type: z.enum(NOTIFICATION_TYPES as [string, ...string[]]).transform((t) => t as (typeof NOTIFICATION_TYPES)[number]),
    inApp: z.boolean(),
    email: z.boolean(),
    titleEn: wording(150),
    titleBn: wording(150),
    bodyEn: wording(1000),
    bodyBn: wording(1000),
  })
  .superRefine((value, ctx) => {
    for (const field of ["titleEn", "titleBn", "bodyEn", "bodyBn"] as const) {
      if (unknownPlaceholders(value[field], value.type).length > 0) {
        ctx.addIssue({ code: "custom", path: [field], message: "validation.placeholder" });
      }
    }
  });
export type TemplateInput = z.output<typeof templateForm>;
