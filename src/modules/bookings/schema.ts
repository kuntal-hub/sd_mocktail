import { z } from "zod";
import { daysBetween, isLocalDate, isLocalTime } from "@/core/dates";
import { isPaise } from "@/core/money";
import { emptyableText, localDate, objectIdString, requiredText, version, wholeNumber } from "@/core/validation";
import { MAX_DAYS_PER_CHANGE } from "@/core/vendor-work";
import { BOOKING_STATUSES } from "@/core/workflow";
import { CHANGE_KINDS } from "./constants";

const optionalDay = z.string().refine((v) => v === "" || isLocalDate(v), "validation.date");
const optionalTime = z.string().refine((v) => v === "" || isLocalTime(v), "validation.time");
const optionalId = z.union([z.literal(""), objectIdString]);

export const caseServices = z
  .array(
    z.object({
      categoryId: objectIdString,
      serviceId: optionalId,
      fulfilment: z.enum(["", "in_house", "vendor"]),
    }),
  )
  .min(1, "validation.chooseOne")
  .max(40, "validation.tooLarge");
export type CaseServiceInput = z.output<typeof caseServices>[number];

export const caseDetails = z
  .object({
    id: objectIdString,
    version,
    eventTypeId: optionalId.refine((v) => v !== "", "validation.chooseOne"),
    eventDate: optionalDay,
    startTime: optionalTime,
    endTime: optionalTime,
    place: requiredText(200),
    guestCount: wholeNumber(1, 100_000),
    zoneId: optionalId,
    services: caseServices,
  })
  .refine((v) => (v.startTime === "") === (v.endTime === ""), { path: ["endTime"], message: "booking.errors.bothTimes" })
  .refine((v) => v.startTime === "" || v.startTime !== v.endTime, { path: ["endTime"], message: "booking.errors.sameTime" });
export type CaseDetailsInput = z.output<typeof caseDetails>;
export type CaseDetailsForm = z.input<typeof caseDetails>;

export const caseNotes = z.object({ id: objectIdString, version, notes: emptyableText(5000) });

/** The customer's wish for a change after a price was accepted (IMP-07). */
export const changeWish = z
  .object({
    bookingId: objectIdString,
    kind: z.enum(CHANGE_KINDS, { error: "validation.chooseOne" }),
    guests: z.union([z.literal("").transform(() => null), wholeNumber(1, 100_000)]),
    note: requiredText(1000),
  })
  .refine((v) => v.kind !== "guest_count" || v.guests !== null, { path: ["guests"], message: "validation.required" });
export type ChangeWishForm = z.input<typeof changeWish>;

export const cancelWish = z.object({ bookingId: objectIdString, reason: requiredText(1000) });

/** Days on which the owner takes no more events, one or several in a row. */
export const blockedDays = z
  .object({ from: localDate, to: z.union([z.literal(""), localDate]), reason: emptyableText(200) })
  .transform((v) => ({ ...v, to: v.to || v.from }))
  .refine((v) => v.to >= v.from, { path: ["to"], message: "validation.date" })
  .refine((v) => daysBetween(v.from, v.to) < MAX_DAYS_PER_CHANGE, { path: ["to"], message: "booking.errors.tooManyDays" });

export const confirmReason = z.object({ id: objectIdString, version, reason: requiredText(500) });
export const stageMove = z.object({ id: objectIdString, version, to: z.enum(["PREPARATION", "IN_PROGRESS", "COMPLETED"]) });

/** The charge is written by the owner every time; an empty field is refused and 0 is an answer (D-038). */
export const cancelDecision = z.object({
  id: objectIdString,
  version,
  charge: z
    .number({ error: "validation.money" })
    .nullable()
    .transform((paise, ctx): number => {
      if (paise !== null && isPaise(paise) && paise >= 0) return paise;
      ctx.addIssue({ code: "custom", message: "validation.money" });
      return z.NEVER;
    }),
  reason: requiredText(1000),
  note: emptyableText(1000),
});
export const cancelRefusal = z.object({ id: objectIdString, version, note: requiredText(1000) });

export const changeDecline = z.object({ id: objectIdString, answer: requiredText(1000) });

export const statusCorrection = z.object({
  id: objectIdString,
  version,
  to: z.enum(BOOKING_STATUSES, { error: "validation.chooseOne" }),
  reason: requiredText(500),
});
