import { z } from "zod";
import { SERVICE_KEYS } from "@/core/service-types";
import { amountInput } from "@/core/money-form";
import { emptyableText, localDate, localTime, objectIdString, requiredText, version } from "@/core/validation";
import { MAX_QUOTE_ROWS, MAX_VENDORS_ASKED, TRACKER_STEPS } from "./constants";

export const vendorRequest = z.object({
  bookingId: objectIdString,
  vendorIds: z.array(objectIdString).min(1, "validation.chooseOne").max(MAX_VENDORS_ASKED, "validation.tooLarge"),
  serviceKeys: z.array(z.enum(SERVICE_KEYS)).min(1, "validation.chooseOne"),
  message: emptyableText(2000),
});
export type VendorRequestInput = z.output<typeof vendorRequest>;

export const requestAnswer = z.discriminatedUnion("accept", [
  z.object({ id: objectIdString, version, accept: z.literal(true) }),
  z.object({ id: objectIdString, version, accept: z.literal(false), reason: requiredText(500) }),
]);
export type RequestAnswer = z.output<typeof requestAnswer>;

/** The amount is the sum of the rows; it is added up on the server. */
export const quoteForm = z.object({
  id: objectIdString,
  version,
  rows: z.array(z.object({ label: requiredText(120), amountPaise: amountInput })).min(1, "validation.required").max(MAX_QUOTE_ROWS, "validation.tooLarge"),
  notes: emptyableText(1000),
  validUntil: z.union([z.literal(""), localDate]),
});
export type QuoteForm = z.output<typeof quoteForm>;

export const quoteDecision = z.discriminatedUnion("decision", [
  z.object({ id: objectIdString, version, decision: z.literal("approve"), expectedPaise: z.number().int() }),
  z.object({ id: objectIdString, version, decision: z.literal("revise"), note: requiredText(500) }),
  z.object({ id: objectIdString, version, decision: z.literal("decline"), note: requiredText(500) }),
]);
export type QuoteDecision = z.output<typeof quoteDecision>;

export const assignmentCancel = z.object({ id: objectIdString, version, reason: requiredText(500) });
export const phoneShare = z.object({ id: objectIdString, version, allow: z.boolean() });

export const workMove = z.object({ id: objectIdString, version, to: z.enum(["preparing", "in_progress", "completed"]) });
export const completionApproval = z.object({ id: objectIdString, version });

export const progressForm = z.object({
  id: objectIdString,
  step: z.enum(TRACKER_STEPS),
  note: emptyableText(500),
  /** an uploaded photo, or "" */
  photoAssetId: z.union([z.literal(""), objectIdString]),
});
export type ProgressForm = z.output<typeof progressForm>;

/** The owner's own report of the day (TRK-02), and a correction of any report (TRK-03). */
export const dayForm = z.object({
  bookingId: objectIdString,
  step: z.enum(TRACKER_STEPS),
  note: emptyableText(500),
  photoAssetId: z.union([z.literal(""), objectIdString]),
});
export type DayForm = z.output<typeof dayForm>;
const why = { id: objectIdString, reason: requiredText(300) };
export const correctionForm = z.discriminatedUnion("how", [
  z.object({ ...why, how: z.literal("undo") }),
  z.object({ ...why, how: z.literal("time"), time: localTime }),
]);
export type CorrectionForm = z.output<typeof correctionForm>;
