"use client";

import { PlusIcon, XIcon } from "lucide-react";
import { Controller, useFieldArray } from "react-hook-form";
import { FormEnd } from "@/components/admin/owner-form";
import { ChoiceSelect } from "@/components/forms/choice-select";
import { useActionForm } from "@/components/forms/use-action-form";
import { useVersionedSave } from "@/components/forms/use-versioned-save";
import { Button, IconButton } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { AUTO_RULES, type AutoRule } from "@/core/planning";
import { saveTimelineAction } from "../../actions";
import { MAX_STEPS, timelineForm, type TimelineFormValues } from "../../schema";

const RULE_NAMES: Readonly<Record<AutoRule, string>> = {
  booking_created: "By itself: the plan was sent to you",
  quotation_accepted: "By itself: the quotation was accepted",
  advance_received: "By itself: the advance has arrived",
  vendors_confirmed: "By itself: everyone who works is confirmed",
  final_paid: "By itself: everything is paid",
};
const RULES = [{ value: "", label: "Customer ticks it" }, ...AUTO_RULES.map((value) => ({ value, label: RULE_NAMES[value] }))];

/** The steps every customer sees, counted back from the day of their event (TL-02). */
export function TimelineForm({ settings }: { settings: TimelineFormValues }) {
  const save = useVersionedSave(settings.version);
  const { form, submit, formError, errorFor, saved, busy } = useActionForm({
    schema: timelineForm,
    defaultValues: settings,
    action: (values) => save((version) => saveTimelineAction({ ...values, version })),
  });
  const steps = useFieldArray({ control: form.control, name: "steps" });
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <ul className="flex flex-col gap-6">
        {steps.fields.map((row, i) => (
          <li key={row.id} className="flex items-start gap-1 border-b border-line pb-6">
            <div className="grid min-w-0 flex-1 gap-4 sm:grid-cols-2">
              <Field label="Step in English" error={errorFor(`steps.${i}.en`)}>
                <Input maxLength={120} {...form.register(`steps.${i}.en`)} />
              </Field>
              <Field label="Step in Bengali" optional error={errorFor(`steps.${i}.bn`)}>
                <Input lang="bn" maxLength={120} {...form.register(`steps.${i}.bn`)} />
              </Field>
              <Field label="Days before the event" error={errorFor(`steps.${i}.daysBefore`)}>
                <Input inputMode="numeric" className="max-w-32" {...form.register(`steps.${i}.daysBefore`)} />
              </Field>
              <Controller
                control={form.control}
                name={`steps.${i}.autoRule`}
                render={({ field }) => (
                  <Field label="Completed" error={errorFor(`steps.${i}.autoRule`)}>
                    <ChoiceSelect value={field.value} onValueChange={field.onChange as (value: string) => void} options={RULES} />
                  </Field>
                )}
              />
            </div>
            <IconButton type="button" label={`Remove step ${i + 1}`} className="mt-6.5" onClick={() => steps.remove(i)}>
              <XIcon />
            </IconButton>
          </li>
        ))}
      </ul>
      {steps.fields.length < MAX_STEPS ? (
        <Button type="button" variant="secondary" size="sm" className="self-start" onClick={() => steps.append({ key: "", en: "", bn: "", daysBefore: "", autoRule: "" })}>
          <PlusIcon aria-hidden="true" />
          Add a step
        </Button>
      ) : null}
      <FormEnd label="Save timeline" busy={busy} saved={saved} invalid={Object.keys(form.formState.errors).length > 0} formError={errorFor("steps") ?? formError} />
    </form>
  );
}
