"use client";

import { type Control, Controller, useWatch } from "react-hook-form";
import { ChoiceSelect, optionsFrom } from "@/components/forms/choice-select";
import { DatePicker } from "@/components/ui/date-picker";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { PAYMENT_METHOD_LABELS, PAYMENT_METHODS, type PaymentMethod } from "@/core/payment-methods";
import { CheckField } from "./fields";

/** The names every form about moved money shares. */
export interface MoneyValues {
  amount: number | null;
  paidOn: string;
  method: PaymentMethod;
  reference: string;
}
type Common = { control: Control<MoneyValues>; errorFor: (name: keyof MoneyValues) => string | undefined };

export function AmountField({ control, errorFor, label, help }: Common & { label: string; help?: string }) {
  return (
    <Controller
      control={control}
      name="amount"
      render={({ field: { onChange, ...field } }) => (
        <Field label={label} help={help} error={errorFor("amount")}>
          <MoneyInput {...field} onValueChange={onChange} />
        </Field>
      )}
    />
  );
}

/** The day the money moved, how, and the number that proves it. */
export function MovedFields({ control, errorFor, dayLabel, today }: Common & { dayLabel: string; today: string }) {
  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2">
        <Controller
          control={control}
          name="paidOn"
          render={({ field }) => (
            <Field label={dayLabel} error={errorFor("paidOn")}>
              <DatePicker value={field.value || null} onValueChange={(d) => field.onChange(d ?? "")} max={today} />
            </Field>
          )}
        />
        <Controller
          control={control}
          name="method"
          render={({ field }) => (
            <Field label="How it was paid" error={errorFor("method")}>
              <ChoiceSelect value={field.value} onValueChange={field.onChange} options={optionsFrom(PAYMENT_METHODS, PAYMENT_METHOD_LABELS)} placeholder="Choose one" />
            </Field>
          )}
        />
      </div>
      <Controller
        control={control}
        name="reference"
        render={({ field }) => (
          <Field label="Reference or cheque number" optional error={errorFor("reference")}>
            <Input autoComplete="off" {...field} />
          </Field>
        )}
      />
    </>
  );
}

/** A question that appears only after the server has asked it, such as "is this amount right?". */
export function AskedCheck({ control, name, label, error }: { control: Control<never>; name: string; label: string; error: string | undefined }) {
  const ticked = useWatch({ control, name: name as never }) as unknown as boolean;
  if (!error && !ticked) return null;
  return (
    <Controller
      control={control}
      name={name as never}
      render={({ field }) => <CheckField label={label} error={error} value={ticked} onValueChange={field.onChange as (value: boolean) => void} />}
    />
  );
}
