import { z } from "zod";
import { isLocalDate, isLocalTime } from "@/core/dates";
import { emptyableText, objectIdString, requiredText, version, wholeNumber } from "@/core/validation";
import { BOOKING_STATUSES } from "@/core/workflow";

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

export const statusCorrection = z.object({
  id: objectIdString,
  version,
  to: z.enum(BOOKING_STATUSES, { error: "validation.chooseOne" }),
  reason: requiredText(500),
});
