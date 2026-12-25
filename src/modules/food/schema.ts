import { z } from "zod";
import { emptyableText, objectIdString, recordId, requiredText, version } from "@/core/validation";
import { optionalRupees, ruleInput } from "@/modules/pricing/rule-input";
import { DIETS, TIERS } from "./constants";

const category = z.string().min(1, "validation.required").pipe(objectIdString);

export const dishInput = z.object({
  id: recordId,
  version,
  nameEn: requiredText(120),
  nameBn: emptyableText(120),
  categoryId: category,
  diet: z.enum(DIETS),
  tier: z.enum(TIERS),
  isLiveCounter: z.boolean(),
  counterRule: ruleInput,
  selling: optionalRupees,
  cost: optionalRupees,
  surcharge: optionalRupees,
  descriptionEn: emptyableText(500),
  descriptionBn: emptyableText(500),
  /** Other spellings, separated by commas. */
  keywords: emptyableText(500),
  alternativeIds: z.array(objectIdString).max(20),
  countsTowardSlab: z.boolean(),
  available: z.boolean(),
  active: z.boolean(),
});
export type DishInput = z.output<typeof dishInput>;
export type DishForm = z.input<typeof dishInput>;

export const quickDishInput = z.object({
  nameEn: requiredText(120),
  nameBn: emptyableText(120),
  categoryId: category,
  diet: z.enum(DIETS),
});
export type QuickDishInput = z.output<typeof quickDishInput>;

const yesNo = z.enum(["yes", "no"]).transform((v) => v === "yes");

/** One change for many dishes at once (FOOD-03). */
export const bulkDishInput = z.intersection(
  z.object({ ids: z.array(objectIdString).min(1, "validation.chooseOne").max(200) }),
  z.discriminatedUnion("field", [
    z.object({ field: z.literal("categoryId"), value: category }),
    z.object({ field: z.literal("diet"), value: z.enum(DIETS) }),
    z.object({ field: z.literal("tier"), value: z.enum(TIERS) }),
    z.object({ field: z.literal("surcharge"), value: optionalRupees }),
    z.object({ field: z.literal("countsTowardSlab"), value: yesNo }),
    z.object({ field: z.literal("available"), value: yesNo }),
    z.object({ field: z.literal("active"), value: yesNo }),
  ]),
);
export type BulkDishInput = z.output<typeof bulkDishInput>;

export const dishImageInput = z.object({ dishId: objectIdString, assetId: objectIdString });

export const dishCategoryInput = z.object({
  id: recordId,
  version,
  nameEn: requiredText(80),
  nameBn: emptyableText(80),
  active: z.boolean(),
});
export type DishCategoryInput = z.output<typeof dishCategoryInput>;

/** 900 KB of text, below the size limit of a server action. */
export const MAX_IMPORT_CHARS = 900_000;
export const dishImportInput = z.object({
  text: z.string().min(1, "validation.required").max(MAX_IMPORT_CHARS, "validation.fileSize"),
  /** false: only check the file and say what would change */
  save: z.boolean(),
});
