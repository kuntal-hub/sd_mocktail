import { z } from "zod";
import { isLocalDate } from "@/core/dates";
import { COMMISSION_BASES, parsePercent } from "@/core/finance";
import { amountInput, paymentMethodInput } from "@/core/money-form";
import { emptyableText, localDate, objectIdString, recordId, requiredText, version } from "@/core/validation";
import { COMMISSION_DIRECTIONS } from "./constants";

const common = {
  bookingId: objectIdString,
  direction: z.enum(COMMISSION_DIRECTIONS, { error: "validation.required" }),
  /** a vendor from the list, or "" and a name */
  vendorId: recordId,
  partyName: emptyableText(150),
  dueDate: z.string().refine((v) => v === "" || isLocalDate(v), "validation.date"),
  notes: emptyableText(500),
};

/** There is no usual rate: the amount, or the rate and what it is a part of, is stated every time (FIN-03). */
export const commissionForm = z
  .discriminatedUnion("basis", [
    // The fields that are not asked for are never read.
    z.object({ basis: z.literal("fixed"), ...common, amount: amountInput, rate: z.string(), base: z.string() }),
    z.object({
      basis: z.literal("percent"),
      ...common,
      amount: z.number().nullable(),
      rate: z.string().transform((value, ctx): number => {
        const bp = parsePercent(value);
        if (bp !== null) return bp;
        ctx.addIssue({ code: "custom", message: "money.errors.percent" });
        return z.NEVER;
      }),
      base: z.enum(COMMISSION_BASES, { error: "validation.required" }),
    }),
  ])
  .refine((v) => v.vendorId !== "" || v.partyName !== "", { path: ["partyName"], message: "validation.required" });
export type CommissionInput = z.output<typeof commissionForm>;

export const commissionPaidForm = z.object({
  id: objectIdString,
  version,
  paidOn: localDate,
  method: paymentMethodInput,
  reference: emptyableText(60),
});
export type CommissionPaidInput = z.output<typeof commissionPaidForm>;

export const voidCommissionForm = z.object({ id: objectIdString, reason: requiredText(500) });
