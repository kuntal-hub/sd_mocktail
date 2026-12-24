import { z } from "zod";
import { MEDIA_PURPOSE_KEYS, type MediaPurpose } from "@/core/media";

/** What the browser says about a file before uploading it. Checked again on the stored file. */
export const uploadStart = z.object({
  purpose: z.enum(MEDIA_PURPOSE_KEYS as [MediaPurpose, ...MediaPurpose[]]),
  name: z.string().trim().min(1, "validation.required").max(500, "validation.tooLong"),
  type: z.string().max(100),
  size: z.number().int().positive(),
});
export type UploadStart = z.output<typeof uploadStart>;
