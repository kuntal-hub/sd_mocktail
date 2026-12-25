"use client";

import { type Control, Controller, type FieldValues, type Path } from "react-hook-form";
import { ChoiceSelect, optionsFrom } from "@/components/forms/choice-select";
import { DatePicker } from "@/components/ui/date-picker";
import { Field } from "@/components/ui/field";
import { PAYMENT_METHOD_LABELS, PAYMENT_METHODS } from "@/core/payment-methods";

export interface PartnerChoice {
  id: string;
  name: string;
}

/** Who paid, when and how: the same three questions on both expense forms. */
export function PaymentFields<Values extends FieldValues & { paidOn: string; method: string; partnerId: string }>({
  control,
  errorFor,
  partners,
  today,
}: {
  control: Control<Values>;
  errorFor: (name: Path<Values>) => string | undefined;
  partners: PartnerChoice[];
  today: string;
}) {
  const name = (key: "paidOn" | "method" | "partnerId") => key as Path<Values>;
  return (
    <>
      {partners.length > 0 ? (
        <Controller
          control={control}
          name={name("partnerId")}
          render={({ field }) => (
            <Field
              label="Paid by"
              help="If a partner paid from their own pocket, the same amount is added to their balance. It still counts as one expense."
              error={errorFor(name("partnerId"))}
            >
              <ChoiceSelect
                value={field.value}
                onValueChange={field.onChange}
                options={[{ value: "", label: "The business" }, ...partners.map((p) => ({ value: p.id, label: p.name }))]}
              />
            </Field>
          )}
        />
      ) : null}
      <div className="grid gap-5 sm:grid-cols-2">
        <Controller
          control={control}
          name={name("paidOn")}
          render={({ field }) => (
            <Field label="Paid on" error={errorFor(name("paidOn"))}>
              <DatePicker value={field.value || null} onValueChange={(d) => field.onChange(d ?? "")} max={today} />
            </Field>
          )}
        />
        <Controller
          control={control}
          name={name("method")}
          render={({ field }) => (
            <Field label="How it was paid" error={errorFor(name("method"))}>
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
    </>
  );
}
