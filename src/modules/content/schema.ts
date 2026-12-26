import { z } from "zod";
import { emptyableText, objectIdString, version } from "@/core/validation";
import { BLOCK_KEYS, BLOCKS, isPolicy } from "./blocks";

const item = z.object({
  titleEn: z.string().trim().min(1, "validation.required").max(200, "validation.tooLong"),
  titleBn: emptyableText(200),
  textEn: emptyableText(3000),
  textBn: emptyableText(3000),
  photoId: z.union([z.literal(""), objectIdString]),
});

/** One website text block, as the owner's form sends it. Bengali may stay empty: English is shown then. */
export const contentBlock = z
  .object({
    key: z.enum(BLOCK_KEYS),
    headingEn: emptyableText(200),
    headingBn: emptyableText(200),
    textEn: emptyableText(5000),
    textBn: emptyableText(5000),
    items: z.array(item).max(60, "validation.tooLong"),
    /** policies only: "I have read this and it is right for my business" */
    reviewed: z.boolean(),
    version,
  })
  .superRefine((block, ctx) => {
    const rule = BLOCKS[block.key];
    if (block.items.length > (rule.items?.max ?? 0)) {
      ctx.addIssue({ code: "custom", path: ["items"], message: "validation.tooLarge" });
    }
    block.items.forEach((it, i) => {
      if (!rule.items?.textOptional && !it.textEn) {
        ctx.addIssue({ code: "custom", path: ["items", i, "textEn"], message: "validation.required" });
      }
    });
    if (isPolicy(block.key) && block.items.length === 0) {
      ctx.addIssue({ code: "custom", path: ["items"], message: "validation.required" });
    }
  });
export type ContentBlockForm = z.input<typeof contentBlock>;
export type ContentBlockInput = z.output<typeof contentBlock>;
