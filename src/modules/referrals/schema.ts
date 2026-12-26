import { z } from "zod";
import { amountInput } from "@/core/money-form";
import { objectIdString, requiredText, version } from "@/core/validation";
import { REFERRAL_CODE, REWARD_KINDS } from "./constants";

/** Off, or on with a reward: there is no default amount. */
export const referralSettings = z.discriminatedUnion("enabled", [
  z.object({ enabled: z.literal(false), rewardKind: z.enum(REWARD_KINDS), reward: z.unknown().transform(() => null), version }),
  z.object({ enabled: z.literal(true), rewardKind: z.enum(REWARD_KINDS), reward: amountInput, version }),
]);
export type ReferralSettingsInput = z.output<typeof referralSettings>;

export const codeForm = z.object({
  code: z
    .string()
    .transform((v) => v.replace(/[\s-]/g, "").toUpperCase())
    .refine((v) => REFERRAL_CODE.test(v), "referral.errors.code"),
});

/** `bookingId`: the booking that becomes cheaper; empty for a reward that is paid out. */
export const approveForm = z.object({ id: objectIdString, version, bookingId: z.union([z.literal(""), objectIdString]) });
export const rejectRewardForm = z.object({ id: objectIdString, version, reason: requiredText(500) });
