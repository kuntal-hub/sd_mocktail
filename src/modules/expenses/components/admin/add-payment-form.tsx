"use client";

import { Controller } from "react-hook-form";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm } from "@/components/forms/use-action-form";
import { useVersionedSave } from "@/components/forms/use-versioned-save";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { MoneyInput } from "@/components/ui/money-input";
import { formatINR, type Paise } from "@/core/money";
import { addExpensePaymentAction } from "../../actions";
import { expensePaymentForm } from "../../schema";
import { type PartnerChoice, PaymentFields } from "./payment-fields";

/** Records that more of an expense was paid. */
export function AddPaymentForm({
  id,
  version,
  duePaise,
  partners,
  today,
}: {
  id: string;
  version: number;
  duePaise: Paise;
  partners: PartnerChoice[];
  today: string;
}) {
  const save = useVersionedSave(version);
  const blank = { id, version, amount: null, paidOn: today, method: "" as never, partnerId: "" };
  const { form, submit, formError, errorFor, saved, busy } = useActionForm({
    schema: expensePaymentForm,
    defaultValues: blank,
    action: (values) => save((current) => addExpensePaymentAction({ ...values, version: current })),
    onSuccess: () => form.reset(blank),
  });
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      {saved ? <FormMessage tone="success">Payment saved.</FormMessage> : null}
      <Controller
        control={form.control}
        name="amount"
        render={({ field: { onChange, ...field } }) => (
          <Field label="Amount paid" help={`Still to pay: ${formatINR(duePaise)}`} error={errorFor("amount")}>
            <MoneyInput {...field} onValueChange={onChange} />
          </Field>
        )}
      />
      <PaymentFields control={form.control as never} errorFor={errorFor as never} partners={partners} today={today} />
      <FormMessage>{formError}</FormMessage>
      <Button type="submit" loading={busy} className="self-start">
        Save payment
      </Button>
    </form>
  );
}
