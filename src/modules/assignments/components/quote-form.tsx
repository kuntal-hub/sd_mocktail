"use client";

import { PlusIcon, XIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Controller, useFieldArray } from "react-hook-form";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm } from "@/components/forms/use-action-form";
import { useVersionedSave } from "@/components/forms/use-versioned-save";
import { Button, IconButton } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { Textarea } from "@/components/ui/textarea";
import { formatINR, isPaise, sum } from "@/core/money";
import type { Result } from "@/core/result";
import { MAX_QUOTE_ROWS } from "../constants";
import type { WorkQuote } from "../queries";
import { quoteForm } from "../schema";

/**
 * The vendor's price in lines. The total is shown while typing, and the server adds it up again.
 * The owner uses the same form to write down the price of a vendor without a login.
 */
export function QuoteForm({
  id,
  version,
  last,
  today,
  action,
  onDone,
}: {
  id: string;
  version: number;
  /** the price sent before, to start from */
  last: WorkQuote | null;
  today: string;
  action: (input: unknown) => Promise<Result<void>>;
  onDone?: () => void;
}) {
  const t = useTranslations("assignment.price");
  const save = useVersionedSave(version);
  const { form, submit, formError, errorFor, busy } = useActionForm({
    schema: quoteForm,
    defaultValues: {
      id,
      version,
      rows: last ? last.breakdown.map((b) => ({ label: b.label, amountPaise: b.amountPaise })) : [{ label: "", amountPaise: null }],
      notes: last?.notes ?? "",
      validUntil: "",
    },
    action: (values) => save((v) => action({ ...values, version: v })),
    onSuccess: onDone,
  });
  const rows = useFieldArray({ control: form.control, name: "rows" });
  const amounts = form.watch("rows").map((r) => r.amountPaise ?? 0);
  const total = amounts.every(isPaise) ? sum(amounts) : 0;
  return (
    <form onSubmit={submit} noValidate className="flex max-w-xl flex-col gap-5">
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1.5 font-medium">{t("rows")}</legend>
        <ul className="flex flex-col gap-4">
          {rows.fields.map((row, i) => (
            <li key={row.id} className="grid grid-cols-[1fr_auto] items-start gap-x-2 gap-y-3 border-b border-line pb-4 sm:grid-cols-[1fr_10rem_auto]">
              <Field label={t("what")} error={errorFor(`rows.${i}.label`)} className="max-sm:col-span-2">
                <Input {...form.register(`rows.${i}.label`)} />
              </Field>
              <Controller
                control={form.control}
                name={`rows.${i}.amountPaise`}
                render={({ field: { onChange, ...field } }) => (
                  <Field label={t("amount")} error={errorFor(`rows.${i}.amountPaise`)}>
                    <MoneyInput {...field} onValueChange={onChange} />
                  </Field>
                )}
              />
              <IconButton type="button" label={t("remove", { number: i + 1 })} className="mt-6.5" disabled={rows.fields.length === 1} onClick={() => rows.remove(i)}>
                <XIcon />
              </IconButton>
            </li>
          ))}
        </ul>
        {rows.fields.length < MAX_QUOTE_ROWS ? (
          <Button type="button" variant="secondary" size="sm" className="self-start" onClick={() => rows.append({ label: "", amountPaise: null })}>
            <PlusIcon aria-hidden="true" />
            {t("add")}
          </Button>
        ) : null}
        <p className="flex justify-between border-t-2 border-forest pt-3 font-medium" aria-live="polite">
          <span>{t("total")}</span>
          <span className="font-display text-h4 text-forest tabular-nums">{formatINR(total)}</span>
        </p>
      </fieldset>
      <Field label={t("notes")} optional help={t("notesHelp")} error={errorFor("notes")}>
        <Textarea rows={3} {...form.register("notes")} />
      </Field>
      <Controller
        control={form.control}
        name="validUntil"
        render={({ field }) => (
          <Field label={t("until")} optional error={errorFor("validUntil")}>
            <DatePicker value={field.value || null} onValueChange={(d) => field.onChange(d ?? "")} min={today} />
          </Field>
        )}
      />
      <FormMessage>{formError}</FormMessage>
      <Button type="submit" loading={busy} className="self-start">
        {last ? t("sendNew") : t("send")}
      </Button>
    </form>
  );
}
