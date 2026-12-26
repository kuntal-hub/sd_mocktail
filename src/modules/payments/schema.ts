import { z } from "zod";
import { amountInput, paymentMethodInput } from "@/core/money-form";
import { emptyableText, localDate, objectIdString, requiredText } from "@/core/validation";
import { RECORDABLE_KINDS } from "./constants";

/** Money that has really arrived and that the owner has checked (7.8). */
export const paymentForm = z.object({
  bookingId: objectIdString,
  kind: z.enum(RECORDABLE_KINDS, { error: "validation.required" }),
  amount: amountInput,
  paidOn: localDate,
  method: paymentMethodInput,
  reference: emptyableText(60),
  notes: emptyableText(500),
  /** ticked after the warning about a repeated reference or about too much money */
  sameReferenceOk: z.boolean(),
  overpaymentOk: z.boolean(),
});
export type PaymentInput = z.output<typeof paymentForm>;

export const voidPaymentForm = z.object({ id: objectIdString, reason: requiredText(500) });
