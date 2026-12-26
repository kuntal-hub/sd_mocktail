import { z } from "zod";
import { isLocalDate, isLocalTime } from "@/core/dates";
import { CARD_LANGUAGES, COLOR_COUNT, DESIGN_EVENT_TYPES, DESIGN_LIMITS, INVITATION_TEMPLATES, MENU_TEMPLATES } from "@/core/designs";
import { SHARE_DAYS } from "@/core/share";
import { emptyableText, objectIdString, recordId, version } from "@/core/validation";

/** A card may be saved half finished, so everything on it may be empty. */
const words = (max: number) => z.object({ en: emptyableText(max), bn: emptyableText(max) });
const { short, line, message, sections, dishes } = DESIGN_LIMITS;
const date = z.string().refine((v) => v === "" || isLocalDate(v), "validation.date");
const time = z.string().refine((v) => v === "" || isLocalTime(v), "validation.time");

export const menuCardContent = z.object({
  title: words(short),
  names: words(line),
  date,
  message: words(message),
  sections: z
    .array(z.object({ title: words(short), dishes: z.array(words(line)).max(dishes, "designs.tooManyDishes") }))
    .max(sections, "designs.tooManyCourses"),
});

export const invitationContent = z.object({
  eventType: z.enum(DESIGN_EVENT_TYPES),
  title: words(short),
  names: words(short),
  secondNames: words(short),
  message: words(message),
  date,
  time,
  venue: words(line),
  address: words(message),
  hosts: words(line),
});

const common = {
  id: recordId,
  version,
  language: z.enum(CARD_LANGUAGES),
  colorSet: z.number().int().min(0).max(COLOR_COUNT - 1),
};
export const designForm = z.discriminatedUnion("kind", [
  z.object({ ...common, kind: z.literal("menu_card"), template: z.enum(MENU_TEMPLATES), content: menuCardContent }),
  z.object({
    ...common,
    kind: z.literal("invitation"),
    template: z.enum(INVITATION_TEMPLATES),
    content: invitationContent,
    /** the photo now on the card, one just uploaded, or "" for none */
    photoId: recordId,
    /** the event whose reply link stands on the card, or "" for none */
    replyEventId: recordId.default(""),
  }),
]);
export type DesignForm = z.output<typeof designForm>;

export const shareDesignForm = z.object({ id: objectIdString, days: z.literal(SHARE_DAYS) });
