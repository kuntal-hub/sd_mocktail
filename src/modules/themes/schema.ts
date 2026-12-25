import { z } from "zod";
import { emptyableText, objectIdString, requiredText, version } from "@/core/validation";
import { DECOR_AREAS, PALETTE_SIZE } from "./constants";

/** A theme as the owner's form sends it (§14.8). Ideas left empty are not shown. */
export const themeForm = z.object({
  id: objectIdString,
  nameEn: requiredText(100),
  nameBn: emptyableText(100),
  storyEn: requiredText(1500),
  storyBn: emptyableText(1500),
  palette: z
    .array(
      z.object({
        nameEn: requiredText(60),
        nameBn: emptyableText(60),
        hex: z
          .string()
          .trim()
          .regex(/^#[0-9a-f]{6}$/i, "validation.invalid")
          .transform((v) => v.toUpperCase()),
      }),
    )
    .min(1, "validation.required")
    .max(PALETTE_SIZE, "validation.tooLarge"),
  ideas: z.array(z.object({ area: z.enum(DECOR_AREAS), en: emptyableText(500), bn: emptyableText(500) })).length(DECOR_AREAS.length),
  categories: z.array(z.string().regex(/^[a-z0-9-]{1,80}$/)).max(40),
  active: z.boolean(),
  version,
});
export type ThemeFormValues = z.input<typeof themeForm>;
export type ThemeInput = z.output<typeof themeForm>;

export const themeMove = z.object({ id: objectIdString, direction: z.enum(["up", "down"]) });
