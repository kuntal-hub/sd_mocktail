"use client";

import * as React from "react";
import { Controller } from "react-hook-form";
import { CheckField } from "@/components/admin/fields";
import { ChoiceSelect, optionsFrom } from "@/components/forms/choice-select";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm } from "@/components/forms/use-action-form";
import { useRequestKey } from "@/components/forms/use-request-key";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { formatINR } from "@/core/money";
import { PAYMENT_METHOD_LABELS, PAYMENT_METHODS } from "@/core/payment-methods";
import { recordPaymentAction } from "../../actions";
import { PAYMENT_KIND_LABELS, type PaymentKind, RECORDABLE_KINDS } from "../../constants";
import { paymentForm } from "../../schema";

/** Money the owner has seen in the bank account or in their hand. There is no payment on this website. */
export function PaymentForm({ bookingId, duePaise, advanceLeftPaise, today }: { bookingId: string; duePaise: number; advanceLeftPaise: number; today: string }) {
  const kind: PaymentKind = advanceLeftPaise > 0 ? "advance" : "partial";
  const blank = () => ({
    bookingId,
    kind,
    amount: null,
    paidOn: today,
    method: "" as never,
    reference: "",
    notes: "",
    sameReferenceOk: false,
    overpaymentOk: false,
  });
  const once = useRequestKey();
  const [confirmed, setConfirmed] = React.useState(false);
  const { form, submit, formError, errorFor, saved, busy } = useActionForm({
    schema: paymentForm,
    defaultValues: blank(),
    action: (values) => once((key) => recordPaymentAction(key, values)),
    onSuccess: (done) => {
      setConfirmed(done.confirmed);
      form.reset(blank());
    },
  });
  const sameReference = errorFor("sameReferenceOk");
  const overpayment = errorFor("overpaymentOk");
  const method = form.watch("method");
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      {saved ? <FormMessage tone="success">{confirmed ? "Payment saved, and the booking is confirmed." : "Payment saved."}</FormMessage> : null}
      <Controller
        control={form.control}
        name="amount"
        render={({ field: { onChange, ...field } }) => (
          <Field
            label="Amount received"
            help={advanceLeftPaise > 0 ? `Still missing for the advance: ${formatINR(advanceLeftPaise)}` : `Still to pay: ${formatINR(Math.max(0, duePaise))}`}
            error={errorFor("amount")}
          >
            <MoneyInput {...field} onValueChange={onChange} />
          </Field>
        )}
      />
      <Controller
        control={form.control}
        name="kind"
        render={({ field }) => (
          <Field label="What it is for" error={errorFor("kind")}>
            <ChoiceSelect value={field.value} onValueChange={field.onChange} options={optionsFrom(RECORDABLE_KINDS, PAYMENT_KIND_LABELS)} />
          </Field>
        )}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <Controller
          control={form.control}
          name="paidOn"
          render={({ field }) => (
            <Field label="Received on" error={errorFor("paidOn")}>
              <DatePicker value={field.value || null} onValueChange={(d) => field.onChange(d ?? "")} max={today} />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="method"
          render={({ field }) => (
            <Field label="How it was paid" error={errorFor("method")}>
              <ChoiceSelect value={field.value} onValueChange={field.onChange} options={optionsFrom(PAYMENT_METHODS, PAYMENT_METHOD_LABELS)} placeholder="Choose one" />
            </Field>
          )}
        />
      </div>
      <Field label={method === "upi" ? "UPI reference" : "Reference or cheque number"} optional error={errorFor("reference")}>
        <Input autoComplete="off" {...form.register("reference")} />
      </Field>
      <Field label="Note" optional help="Only you see this." error={errorFor("notes")}>
        <Input {...form.register("notes")} />
      </Field>
      {sameReference || form.watch("sameReferenceOk") ? (
        <Controller
          control={form.control}
          name="sameReferenceOk"
          render={({ field }) => <CheckField label="It is another payment with the same reference" error={sameReference} value={field.value} onValueChange={field.onChange} />}
        />
      ) : null}
      {overpayment || form.watch("overpaymentOk") ? (
        <Controller
          control={form.control}
          name="overpaymentOk"
          render={({ field }) => <CheckField label="The amount is right" error={overpayment} value={field.value} onValueChange={field.onChange} />}
        />
      ) : null}
      <FormMessage>{formError}</FormMessage>
      <Button type="submit" loading={busy} className="self-start">
        Record verified payment
      </Button>
    </form>
  );
}
