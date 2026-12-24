import { z } from "zod";
import { SERVICE_KEYS } from "@/core/service-types";
import { email, phoneIN, requiredText } from "@/core/validation";

/** Input for the account forms. The same schemas run in the browser and on the server (TECH-08). */
export const PASSWORD_MIN = 8;
/** The owner's account opens everything, so its password is longer (also in `pnpm owner:create`). */
export const OWNER_PASSWORD_MIN = 12;
export const PASSWORD_MAX = 128;

export const newPassword = z
  .string({ error: "validation.required" })
  .min(1, "validation.required")
  .min(PASSWORD_MIN, "validation.passwordShort")
  .max(PASSWORD_MAX, "validation.tooLong");

export const otpCode = z
  .string({ error: "validation.required" })
  .trim()
  .min(1, "validation.required")
  .regex(/^\d{6}$/, "validation.code");

const consent = z.boolean().refine((v) => v, "validation.consent");

export const customerRegistration = z.object({
  name: requiredText(100),
  email,
  phone: phoneIN,
  password: newPassword,
  consent,
});
export type CustomerRegistration = z.output<typeof customerRegistration>;

export const vendorRegistration = z.object({
  businessName: requiredText(150),
  name: requiredText(100),
  email,
  phone: phoneIN,
  serviceKeys: z.array(z.enum(SERVICE_KEYS)).min(1, "validation.chooseOne"),
  areaNotes: requiredText(500),
  password: newPassword,
  consent,
});
export type VendorRegistration = z.output<typeof vendorRegistration>;

export const codeForm = z.object({ code: otpCode });
export const emailForm = z.object({ email });
export const passwordSignIn = z.object({
  email,
  password: z.string({ error: "validation.required" }).min(1, "validation.required").max(PASSWORD_MAX, "validation.tooLong"),
});
export const codeSignIn = z.object({ email, code: otpCode });
/** An app code (6 digits) or one of the owner's recovery codes. */
export const twoFactorForm = z.object({
  code: requiredText(40).transform((v) => v.replace(/\s/g, "")),
  recovery: z.boolean(),
});
export const passwordReset = z.object({ email, code: otpCode, password: newPassword });
const currentPassword = z
  .string({ error: "validation.required" })
  .min(1, "validation.required")
  .max(PASSWORD_MAX, "validation.tooLong");
export const passwordChange = z.object({ currentPassword, newPassword });
export const ownerPasswordChange = z.object({
  currentPassword,
  newPassword: z
    .string({ error: "validation.required" })
    .min(1, "validation.required")
    .min(OWNER_PASSWORD_MIN, "validation.ownerPasswordShort")
    .max(PASSWORD_MAX, "validation.tooLong"),
});
/** Asked again before two-step sign-in is changed. */
export const passwordConfirm = z.object({ currentPassword });
