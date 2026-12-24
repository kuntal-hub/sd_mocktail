import { z } from "zod";
import { phoneIN, requiredText, version } from "@/core/validation";

/** What a vendor may change about themselves. */
export const vendorDetails = z.object({
  contactPerson: requiredText(100),
  phone: phoneIN,
  areaNotes: requiredText(500),
  locale: z.enum(["en", "bn"], "validation.required"),
  version,
});
export type VendorDetails = z.output<typeof vendorDetails>;
