"use client";

import { Controller, useWatch } from "react-hook-form";
import { DecisionButton } from "@/components/admin/decision-button";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { parsePercent, sharesTotal } from "@/core/finance";
import { formatBp } from "@/core/money";
import { addAgreementAction, voidAgreementAction } from "../../actions";
import type { PartnerOption } from "../../queries";
import { agreementForm } from "../../schema";

/** A new share agreement (PTR-03). Nothing is filled in: there is no default share. */
export function AgreementForm({ partners }: { partners: PartnerOption[] }) {
  const blank = { effectiveFrom: "", shares: partners.map((p) => ({ partnerId: p.id, percent: "" })), note: "" };
  const { form, submit, formError, errorFor, saved, busy } = useActionForm({
    schema: agreementForm,
    defaultValues: blank,
    action: addAgreementAction,
    onSuccess: () => form.reset(blank),
  });
  const typed = useWatch({ control: form.control, name: "shares" });
  const total = sharesTotal((typed ?? []).map((s) => ({ percentBp: parsePercent(s.percent) ?? 0 })));
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      {saved ? <FormMessage tone="success">Agreement saved.</FormMessage> : null}
      <Controller
        control={form.control}
        name="effectiveFrom"
        render={({ field }) => (
          <Field label="In force from" error={errorFor("effectiveFrom")}>
            <DatePicker value={field.value || null} onValueChange={(d) => field.onChange(d ?? "")} />
          </Field>
        )}
      />
      <fieldset className="flex flex-col gap-4" aria-describedby="shares-total">
        <legend className="mb-3 font-medium">Shares in percent</legend>
        {partners.map((p, i) => (
          <Field key={p.id} label={p.name} error={errorFor(`shares.${i}.percent`)}>
            <Input
              inputMode="decimal"
              autoComplete="off"
              className="text-right tabular-nums sm:max-w-40"
              {...form.register(`shares.${i}.percent`)}
            />
          </Field>
        ))}
        <p
          id="shares-total"
          aria-live="polite"
          className="flex justify-between border-t border-line px-3 pt-3 font-medium sm:max-w-40"
        >
          <span>Total</span>
          <span className="tabular-nums">{formatBp(total)}</span>
        </p>
        <FormMessage>{errorFor("shares")}</FormMessage>
      </fieldset>
      <Field label="Note" optional error={errorFor("note")}>
        <Input autoComplete="off" {...form.register("note")} />
      </Field>
      <FormMessage>{formError}</FormMessage>
      <Button type="submit" loading={busy} className="self-start">
        Save agreement
      </Button>
    </form>
  );
}

export function VoidAgreement({ id, from }: { id: string; from: string }) {
  return (
    <DecisionButton
      label="Void agreement"
      title="Void this agreement?"
      description={`The shares from ${from} are no longer used for new profit distributions. The agreement stays on record with your reason.`}
      reasonLabel="Why is it void?"
      done="The agreement is void."
      destructive
      trigger={
        <Button variant="quiet" size="sm" aria-label={`Void the agreement from ${from}`}>
          Void
        </Button>
      }
      action={(reason) => voidAgreementAction({ id, reason })}
    />
  );
}
