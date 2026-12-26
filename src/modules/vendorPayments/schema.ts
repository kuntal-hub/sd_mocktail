import { z } from "zod";
import { isPaise } from "@/core/money";
import { amountInput, paymentMethodInput } from "@/core/money-form";
import { emptyableText, localDate, objectIdString, requiredText, version } from "@/core/validation";
import { VENDOR_MONEY_TYPES, VENDOR_PAYMENT_KINDS } from "./constants";

export const vendorPaymentForm = z.object({
  assignmentId: objectIdString,
  type: z.enum(VENDOR_MONEY_TYPES),
  /** not read for money that came back */
  kind: z.enum(VENDOR_PAYMENT_KINDS, { error: "validation.required" }),
  amount: amountInput,
  paidOn: localDate,
  method: paymentMethodInput,
  reference: emptyableText(60),
  notes: emptyableText(500),
  /** ticked after the warning that this is more than agreed (PAY-09) */
  overAgreedOk: z.boolean(),
});
export type VendorPaymentInput = z.output<typeof vendorPaymentForm>;

export const voidVendorPaymentForm = z.object({ id: objectIdString, reason: requiredText(500) });

/** What a vendor keeps after their work was cancelled. 0 is an answer; an empty field is not. */
export const settleVendorForm = z.object({
  assignmentId: objectIdString,
  version,
  amount: z
    .number({ error: "validation.money" })
    .nullable()
    .transform((paise, ctx): number => {
      if (paise !== null && isPaise(paise) && paise >= 0) return paise;
      ctx.addIssue({ code: "custom", message: "validation.money" });
      return z.NEVER;
    }),
});
