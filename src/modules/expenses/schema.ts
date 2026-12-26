import { z } from "zod";
import { EXPENSE_CATEGORIES } from "@/core/finance";
import { amountInput, paymentMethodInput } from "@/core/money-form";
import { emptyableText, localDate, objectIdString, recordId, requiredText, version } from "@/core/validation";

const payment = {
  paidOn: localDate,
  method: paymentMethodInput,
  /** The partner who paid from their own pocket, or "" when the business paid. */
  partnerId: recordId,
};

const expense = {
  category: z.enum(EXPENSE_CATEGORIES, { error: "validation.required" }),
  description: requiredText(200),
  amount: amountInput,
  date: localDate,
  notes: emptyableText(2000),
  /** An uploaded bill, or "". */
  billAssetId: recordId,
  /** the booking it was for, or "" for the business in general */
  bookingId: recordId,
  /** ticked after the warning that a vendor of this booking may already cover it (EXP-04) */
  doubleCountOk: z.boolean(),
};
/** What the form still holds for a choice that does not ask for it. It is never read. */
const notAsked = { paidAmount: z.number().nullable() };

export const expenseForm = z
  .discriminatedUnion("paid", [
    z.object({ paid: z.literal("paid"), ...expense, ...payment, ...notAsked }),
    z
      .object({ paid: z.literal("part_paid"), ...expense, ...payment, paidAmount: amountInput })
      .refine((v) => v.paidAmount < v.amount, { message: "money.errors.partMissing", path: ["paidAmount"] }),
    z.object({
      paid: z.literal("unpaid"),
      ...expense,
      ...notAsked,
      paidOn: z.string(),
      method: z.string(),
      partnerId: z.string(),
    }),
  ])
  .transform((form) => {
    const { category, description, amount, date, notes, billAssetId, bookingId, doubleCountOk } = form;
    return {
      category,
      description,
      amount,
      date,
      notes,
      billAssetId,
      bookingId,
      doubleCountOk,
      payment:
        form.paid === "unpaid"
          ? null
          : {
              amountPaise: form.paid === "paid" ? amount : form.paidAmount,
              date: form.paidOn,
              method: form.method,
              partnerId: form.partnerId,
            },
    };
  });
export type ExpenseInput = z.output<typeof expenseForm>;

/** `version` stops the same payment from being added twice. */
export const expensePaymentForm = z.object({ id: objectIdString, version, amount: amountInput, ...payment });
export type ExpensePaymentInput = z.output<typeof expensePaymentForm>;

export const billForm = z.object({ id: objectIdString, assetId: objectIdString });
export const voidExpenseForm = z.object({ id: objectIdString, reason: requiredText(500) });

/** The category in the address bar of the expense list and its export; anything else means all. */
export const expenseCategoryParam = z.enum(EXPENSE_CATEGORIES).nullable().catch(null);

export interface ExpenseFilter {
  from: string | null;
  to: string | null;
  category: z.output<typeof expenseCategoryParam>;
}
