import { z } from "zod";
import { amountInput, paymentMethodInput } from "@/core/money-form";
import { emptyableText, localDate, objectIdString, recordId, requiredText, version } from "@/core/validation";
import { RECORDABLE_KINDS, REFUND_KINDS } from "./constants";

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

/** What a customer sends after paying by UPI (PAY-03). It has at least six letters or digits, like every reference. */
export const paidForm = z.object({
  bookingId: objectIdString,
  amount: amountInput,
  paidOn: localDate,
  reference: requiredText(60).refine((v) => v.replace(/[^A-Za-z0-9]/g, "").length >= 6, "payment.errors.reference"),
  /** an uploaded screenshot, or "" */
  proofAssetId: recordId,
});
export type PaidForm = z.output<typeof paidForm>;

export const verifyForm = z.object({ id: objectIdString, version, sameReferenceOk: z.boolean(), overpaymentOk: z.boolean() });
export type VerifyInput = z.output<typeof verifyForm>;

export const rejectForm = z.object({ id: objectIdString, version, reason: requiredText(500) });

export const refundForm = z.object({
  bookingId: objectIdString,
  kind: z.enum(REFUND_KINDS, { error: "validation.required" }),
  /** a price reduction only: false = they pay less, no money goes back */
  paid: z.boolean(),
  amount: amountInput,
  paidOn: localDate,
  method: paymentMethodInput,
  reference: emptyableText(60),
  reason: requiredText(500),
});
export type RefundInput = z.output<typeof refundForm>;
