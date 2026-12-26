import { z } from "zod";
import { CONCEPT_LIMITS, CONCEPT_SETTINGS, CONCEPT_SOURCES } from "@/core/concepts";
import { MAX_BUDGET_PAISE } from "@/core/event-budget";
import { emptyableText, objectIdString, recordId, requiredText, version } from "@/core/validation";
import { DECOR_AREAS } from "@/modules/themes/constants";

const L = CONCEPT_LIMITS;
const hex = z
  .string()
  .regex(/^#[0-9a-f]{6}$/i, "validation.invalid")
  .transform((v) => v.toUpperCase());

/** A look as the editor sends it. Every area is there; those left empty are not kept. */
export const conceptForm = z.object({
  id: recordId,
  version,
  source: z.enum(CONCEPT_SOURCES),
  eventTypeId: recordId,
  themeId: recordId,
  setting: z.enum(CONCEPT_SETTINGS),
  name: requiredText(L.name),
  story: emptyableText(L.story),
  palette: z.array(z.object({ name: emptyableText(L.colourName), hex })).max(L.colours, "validation.tooLarge"),
  areas: z
    .array(z.object({ area: z.enum(DECOR_AREAS), text: emptyableText(L.area) }))
    .max(DECOR_AREAS.length)
    .refine((list) => new Set(list.map((a) => a.area)).size === list.length, "validation.invalid"),
  menuMood: emptyableText(L.menuMood),
  serviceIds: z.array(objectIdString).max(L.services, "studio.errors.tooManyServices"),
});
export type ConceptValues = z.input<typeof conceptForm>;
export type ConceptInput = z.output<typeof conceptForm>;

/** A photo of at most about 600 KB, made small in the browser; as text it is a third longer. */
export const MAX_PHOTO_TEXT = 800_000;

/** What the customer tells us for an assisted idea (AI-01). */
export const ideaForm = z.object({
  eventTypeId: recordId,
  themeId: recordId,
  setting: z.enum(CONCEPT_SETTINGS),
  budget: z.number({ error: "validation.money" }).int().min(0, "validation.money").max(MAX_BUDGET_PAISE, "validation.tooLarge").nullable(),
  colours: emptyableText(120),
  wishes: emptyableText(L.wishes),
  /** a JPEG as base64, or "" for none; it is passed on once and never stored */
  photo: z
    .string()
    .max(MAX_PHOTO_TEXT, "studio.errors.photo")
    .regex(/^(?:|\/9j\/[A-Za-z0-9+/]+={0,2})$/, "studio.errors.photo"),
});
export type IdeaValues = z.input<typeof ideaForm>;
export type IdeaInput = z.output<typeof ideaForm>;

export const picturesFor = z.object({ themeId: recordId, eventTypeId: recordId, serviceIds: z.array(objectIdString).max(L.services) });
