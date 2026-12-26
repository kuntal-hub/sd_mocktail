"use client";

import { Controller, useWatch } from "react-hook-form";
import { DateField } from "@/components/admin/fields";
import { AmountField } from "@/components/admin/money-fields";
import { ChoiceSelect, optionsFrom } from "@/components/forms/choice-select";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm } from "@/components/forms/use-action-form";
import { useRequestKey } from "@/components/forms/use-request-key";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/toggle-group";
import { COMMISSION_BASE_LABELS, COMMISSION_BASES } from "@/core/finance";
import { addCommissionAction } from "../../actions";
import { COMMISSION_DIRECTION_LABELS } from "../../constants";
import { commissionForm } from "../../schema";

/** A commission on one booking (FIN-03). The amount, or the rate and what it is a part of, is stated every time. */
export function CommissionForm({ bookingId, vendors }: { bookingId: string; vendors: { id: string; name: string }[] }) {
  const once = useRequestKey();
  const blank = {
    basis: "fixed" as "fixed" | "percent",
    bookingId,
    direction: "payable" as const,
    vendorId: "",
    partyName: "",
    dueDate: "",
    notes: "",
    amount: null,
    rate: "",
    base: "",
  };
  const { form, submit, formError, errorFor, saved, busy } = useActionForm({
    schema: commissionForm,
    defaultValues: blank as never,
    action: (values) => once((key) => addCommissionAction(key, values)),
    onSuccess: () => form.reset(blank as never),
  });
  const [basis, vendorId] = useWatch({ control: form.control, name: ["basis", "vendorId"] });
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      {saved ? <FormMessage tone="success">Commission saved.</FormMessage> : null}
      <Controller
        control={form.control}
        name="direction"
        render={({ field }) => (
          <SegmentedControl aria-label="Which way the money goes" className="self-start" value={field.value} onValueChange={field.onChange}>
            <SegmentedControlItem value="payable">{COMMISSION_DIRECTION_LABELS.payable}</SegmentedControlItem>
            <SegmentedControlItem value="receivable">{COMMISSION_DIRECTION_LABELS.receivable}</SegmentedControlItem>
          </SegmentedControl>
        )}
      />
      {vendors.length > 0 ? (
        <Controller
          control={form.control}
          name="vendorId"
          render={({ field }) => (
            <Field label="Who" error={errorFor("vendorId")}>
              <ChoiceSelect value={field.value} onValueChange={field.onChange} options={[{ value: "", label: "Someone else" }, ...vendors.map((v) => ({ value: v.id, label: v.name }))]} />
            </Field>
          )}
        />
      ) : null}
      {vendorId === "" ? (
        <Field label="Name" error={errorFor("partyName")}>
          <Input autoComplete="off" {...form.register("partyName")} />
        </Field>
      ) : null}
      <Controller
        control={form.control}
        name="basis"
        render={({ field }) => (
          <SegmentedControl
            aria-label="How the amount is set"
            className="self-start"
            value={field.value}
            onValueChange={(next) => {
              field.onChange(next);
              form.clearErrors();
            }}
          >
            <SegmentedControlItem value="fixed">Fixed amount</SegmentedControlItem>
            <SegmentedControlItem value="percent">Percentage</SegmentedControlItem>
          </SegmentedControl>
        )}
      />
      {basis === "fixed" ? (
        <AmountField control={form.control as never} errorFor={errorFor as never} label="Amount" />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Percentage" error={errorFor("rate")}>
            <Input inputMode="decimal" autoComplete="off" {...form.register("rate")} />
          </Field>
          <Controller
            control={form.control}
            name="base"
            render={({ field }) => (
              <Field label="Of what" error={errorFor("base")}>
                <ChoiceSelect value={field.value} onValueChange={field.onChange} options={optionsFrom(COMMISSION_BASES, COMMISSION_BASE_LABELS)} placeholder="Choose one" />
              </Field>
            )}
          />
          <p className="text-small text-charcoal-muted sm:col-span-2">Worked out once from the figures of today, and then it stays.</p>
        </div>
      )}
      <Controller
        control={form.control}
        name="dueDate"
        render={({ field }) => <DateField label="Due by" error={errorFor("dueDate")} value={field.value} onValueChange={field.onChange} />}
      />
      <Field label="Note" optional error={errorFor("notes")}>
        <Input {...form.register("notes")} />
      </Field>
      <FormMessage>{formError}</FormMessage>
      <Button type="submit" loading={busy} className="self-start">
        Save commission
      </Button>
    </form>
  );
}
