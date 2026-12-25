"use client";

import { Controller, useWatch } from "react-hook-form";
import { DecisionButton } from "@/components/admin/decision-button";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm } from "@/components/forms/use-action-form";
import { useRequestKey } from "@/components/forms/use-request-key";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { MoneyInput } from "@/components/ui/money-input";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/toggle-group";
import { formatINR, type Paise } from "@/core/money";
import { addLedgerEntryAction, settlePartnerAction, voidLedgerEntryAction } from "../../actions";
import { ledgerForm, settlementForm } from "../../schema";
import { MoneyFields } from "./money-fields";

/** Money a partner puts in or takes out (PTR-02). */
export function LedgerEntryForm({ partnerId, active, today }: { partnerId: string; active: boolean; today: string }) {
  const once = useRequestKey();
  const blank = {
    partnerId,
    type: active ? ("contribution" as const) : ("withdrawal" as const),
    amount: null,
    date: today,
    method: "" as never,
    ref: "",
    notes: "",
  };
  const { form, submit, formError, errorFor, saved, busy } = useActionForm({
    schema: ledgerForm,
    defaultValues: blank,
    action: (values) => once((key) => addLedgerEntryAction(key, values)),
    onSuccess: () => form.reset(blank),
  });
  const type = useWatch({ control: form.control, name: "type" });
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      {saved ? <FormMessage tone="success">Saved. It is in the history above.</FormMessage> : null}
      {active ? (
        <Controller
          control={form.control}
          name="type"
          render={({ field }) => (
            <SegmentedControl aria-label="What happened?" className="self-start" value={field.value} onValueChange={field.onChange}>
              <SegmentedControlItem value="contribution">Put money in</SegmentedControlItem>
              <SegmentedControlItem value="withdrawal">Took money out</SegmentedControlItem>
            </SegmentedControl>
          )}
        />
      ) : null}
      <Controller
        control={form.control}
        name="amount"
        render={({ field: { onChange, ...field } }) => (
          <Field label="Amount" error={errorFor("amount")}>
            <MoneyInput {...field} onValueChange={onChange} />
          </Field>
        )}
      />
      <MoneyFields control={form.control as never} errorFor={errorFor} today={today} />
      <FormMessage>{formError}</FormMessage>
      <Button type="submit" loading={busy} className="self-start">
        {type === "contribution" ? "Save contribution" : "Save withdrawal"}
      </Button>
    </form>
  );
}

/** Pays the whole balance, so that it becomes zero. The server works from the balance it finds itself. */
export function SettleForm({
  partnerId,
  name,
  balancePaise,
  settlePaise,
  today,
}: {
  partnerId: string;
  name: string;
  balancePaise: Paise;
  /** the amount to pay, without a sign */
  settlePaise: Paise;
  today: string;
}) {
  const { form, submit, formError, errorFor, busy } = useActionForm({
    schema: settlementForm,
    defaultValues: { partnerId, balancePaise, date: today, method: "" as never, ref: "", notes: "" },
    action: settlePartnerAction,
  });
  const amount = formatINR(settlePaise);
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <p>
        {balancePaise > 0 ? `The business pays ${name} ${amount}.` : `${name} pays the business ${amount}.`} The balance is
        then zero.
      </p>
      <MoneyFields control={form.control as never} errorFor={errorFor} today={today} />
      <FormMessage>{formError}</FormMessage>
      <Button type="submit" variant="secondary" loading={busy} className="self-start">
        Record this settlement
      </Button>
    </form>
  );
}

export function VoidEntry({ id, what }: { id: string; what: string }) {
  return (
    <DecisionButton
      label="Void entry"
      title="Void this entry?"
      description={`${what}. It no longer counts in the balance, and it cannot be brought back. It stays in the history with your reason.`}
      reasonLabel="Why is it void?"
      done="The entry is void."
      destructive
      trigger={
        <Button variant="quiet" size="sm" aria-label={`Void: ${what}`}>
          Void
        </Button>
      }
      action={(reason) => voidLedgerEntryAction({ id, reason })}
    />
  );
}
