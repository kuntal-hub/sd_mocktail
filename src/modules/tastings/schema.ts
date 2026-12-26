import { z } from "zod";
import { isPaise, type Paise } from "@/core/money";
import { amountInput, paymentMethodInput } from "@/core/money-form";
import { MAX_TASTING_DISHES, MAX_TASTING_PEOPLE } from "@/core/tastings";
import { emptyableText, localDate, localTime, objectIdString, recordId, version, wholeNumber } from "@/core/validation";

export const tastingForm = z.object({
  /** "" = not for a booking yet */
  bookingId: recordId,
  /** "" = our own kitchen */
  vendorId: recordId,
  date: localDate,
  time: localTime,
  participants: wholeNumber(1, MAX_TASTING_PEOPLE),
  menuItemIds: z.array(objectIdString).max(MAX_TASTING_DISHES, "tasting.errors.tooManyDishes"),
  note: emptyableText(500),
});
export type TastingInput = z.output<typeof tastingForm>;

export const tastingDay = z.object({ vendorId: recordId, date: localDate });
export const tastingRef = z.object({ id: objectIdString, version });
export const anotherTime = tastingRef.extend({ date: localDate, time: localTime });

/** 0 is an answer: it costs nothing. An empty field is not. */
const chargeInput = z
  .number({ error: "validation.money" })
  .nullable()
  .transform((paise, ctx): Paise => {
    if (paise !== null && isPaise(paise) && paise >= 0) return paise;
    ctx.addIssue({ code: "custom", message: "validation.required" });
    return z.NEVER;
  });

export const tastingAnswer = tastingRef.extend({ date: localDate, time: localTime, charge: chargeInput, note: emptyableText(500) });
export type TastingAnswer = z.output<typeof tastingAnswer>;

export const tastingDecline = tastingRef.extend({ reason: z.string().trim().min(1, "validation.required").max(500, "validation.tooLong") });

export const tastingPaid = tastingRef.extend({
  bookingId: objectIdString,
  amount: amountInput,
  paidOn: localDate,
  method: paymentMethodInput,
  reference: emptyableText(60),
  sameReferenceOk: z.boolean(),
});
export type TastingPaid = z.output<typeof tastingPaid>;