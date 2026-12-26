import { z } from "zod";
import { isLocalDate } from "@/core/dates";
import { emptyableText, objectIdString, recordId, version } from "@/core/validation";
import { BUDGET_RANGES, GUEST_RANGES, youtubeId } from "./constants";

const ids = z.array(objectIdString).min(1, "validation.chooseOne").max(200, "validation.tooLarge");
const budget = z.union([z.literal(""), z.enum(BUDGET_RANGES)]);
const guests = z.union([z.literal(""), z.enum(GUEST_RANGES)]);

/** One gallery item's details (GAL-02). Empty choices mean "not stated". */
export const galleryItemForm = z.object({
  id: objectIdString,
  titleEn: emptyableText(150),
  titleBn: emptyableText(150),
  captionEn: emptyableText(500),
  captionBn: emptyableText(500),
  eventTypeId: recordId,
  categoryIds: z.array(objectIdString).max(20, "validation.tooLarge"),
  themeId: recordId,
  budgetRange: budget,
  guestRange: guests,
  eventDate: z.string().refine((v) => v === "" || isLocalDate(v), "validation.date"),
  featured: z.boolean(),
  consentNote: emptyableText(500),
  version,
});
export type GalleryItemFormValues = z.input<typeof galleryItemForm>;
export type GalleryItemInput = z.output<typeof galleryItemForm>;

/** Tagging many at once (GAL-03): an empty field leaves that tag as it is. */
export const bulkTags = z.object({
  ids,
  eventTypeId: recordId,
  addCategoryId: recordId,
  themeId: recordId,
  budgetRange: budget,
  guestRange: guests,
  featured: z.enum(["", "yes", "no"]),
});
export type BulkTagsInput = z.output<typeof bulkTags>;

/** GAL-04: both statements must be true; they are stored with who said it and when. */
export const publishItems = z.object({
  ids,
  consent: z.literal(true, "validation.required"),
  realEvent: z.literal(true, "validation.required"),
});
export const chosenItems = z.object({ ids });

export const moveItem = z.object({ id: objectIdString, to: z.enum(["up", "down", "first"]) });

export const youtubeForm = z.object({
  address: z.string().trim().min(1, "validation.required").refine((v) => youtubeId(v) !== null, "validation.link"),
  titleEn: emptyableText(150),
  titleBn: emptyableText(150),
});
export type YoutubeInput = z.output<typeof youtubeForm>;
