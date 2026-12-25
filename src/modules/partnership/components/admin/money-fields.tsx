"use client";

import { type Control, Controller } from "react-hook-form";
import { ChoiceSelect, optionsFrom } from "@/components/forms/choice-select";
import { DatePicker } from "@/components/ui/date-picker";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PAYMENT_METHOD_LABELS, PAYMENT_METHODS, type PaymentMethod } from "@/core/payment-methods";

interface MoneyValues {
  date: string;
  method: PaymentMethod;
  ref: string;
  notes: string;
}

/** When and how the money moved: the same questions for every ledger entry. */
export function MoneyFields({
  control,
  errorFor,
  today,
}: {
  control: Control<MoneyValues>;
  errorFor: (name: keyof MoneyValues) => string | undefined;
  today: string;
}) {
  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2">
        <Controller
          control={control}
          name="date"
          render={({ field }) => (
            <Field label="Date" error={errorFor("date")}>
              <DatePicker value={field.value || null} onValueChange={(d) => field.onChange(d ?? "")} max={today} />
            </Field>
          )}
        />
        <Controller
          control={control}
          name="method"
          render={({ field }) => (
            <Field label="How it was paid" error={errorFor("method")}>
              <ChoiceSelect
                value={field.value}
                onValueChange={field.onChange}
                options={optionsFrom(PAYMENT_METHODS, PAYMENT_METHOD_LABELS)}
                placeholder="Choose one"
              />
            </Field>
          )}
        />
      </div>
      <Controller
        control={control}
        name="ref"
        render={({ field }) => (
          <Field label="Reference" optional help="For example the UPI or bank transaction number." error={errorFor("ref")}>
            <Input autoComplete="off" {...field} />
          </Field>
        )}
      />
      <Controller
        control={control}
        name="notes"
        render={({ field }) => (
          <Field label="Notes" optional error={errorFor("notes")}>
            <Input autoComplete="off" {...field} />
          </Field>
        )}
      />
    </>
  );
}
