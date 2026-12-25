import { z } from "zod";
import { CATERING_TYPES } from "@/core/pricing";
import { emptyableText, objectIdString, recordId, requiredText, version } from "@/core/validation";
import { optionalCount } from "@/modules/pricing/rule-input";
import { SLOT_RULES } from "./constants";

const key = z.string().regex(/^[a-z][a-z0-9-]{0,40}$/);

const slotInput = z
  .object({
    key,
    rule: z.enum(SLOT_RULES),
    options: z.array(z.object({ menuItemId: objectIdString, isDefault: z.boolean() })).max(20),
    noteEn: emptyableText(200),
    noteBn: emptyableText(200),
  })
  .superRefine((slot, ctx) => {
    const wrong = (message: string) => ctx.addIssue({ code: "custom", path: ["options"], message: `pricing.errors.${message}` });
    const chosen = slot.options.filter((o) => o.isDefault).length;
    if (new Set(slot.options.map((o) => o.menuItemId)).size !== slot.options.length) wrong("dishTwice");
    else if (slot.rule === "single" && slot.options.length !== 1) wrong("oneDish");
    else if (slot.rule !== "single" && slot.options.length < 2) wrong("twoDishes");
    else if (slot.rule === "alternatives" ? chosen === 0 : chosen !== 1) wrong("noChoice");
  });

/** The dishes of a ready menu or a package, as the owner's form sends them. */
export const menuSections = z
  .array(z.object({ key, titleEn: requiredText(80), titleBn: emptyableText(80), slots: z.array(slotInput).max(60) }))
  .max(20)
  .refine((sections) => {
    const keys = sections.flatMap((s) => [`section ${s.key}`, ...s.slots.map((slot) => slot.key)]);
    return new Set(keys).size === keys.length;
  }, "validation.invalid");

export const menuTemplateInput = z.object({
  id: recordId,
  version,
  nameEn: requiredText(120),
  nameBn: emptyableText(120),
  descriptionEn: emptyableText(500),
  descriptionBn: emptyableText(500),
  suggestedCateringType: z.union([z.literal(""), z.enum(CATERING_TYPES)]),
  suggestedGuests: optionalCount,
  featured: z.boolean(),
  sections: menuSections,
});
export type MenuTemplateInput = z.output<typeof menuTemplateInput>;
export type MenuTemplateForm = z.input<typeof menuTemplateInput>;

export const menuStatusInput = z.object({ id: objectIdString, status: z.enum(["draft", "active", "archived"]) });
