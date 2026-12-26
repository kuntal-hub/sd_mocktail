"use client";

import { PlusIcon, XIcon } from "lucide-react";
import { Controller, useFieldArray } from "react-hook-form";
import { CheckField } from "@/components/admin/fields";
import { FormEnd } from "@/components/admin/owner-form";
import { useActionForm } from "@/components/forms/use-action-form";
import { useVersionedSave } from "@/components/forms/use-versioned-save";
import { Button, IconButton } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { Textarea } from "@/components/ui/textarea";
import { saveBookingSettingsAction } from "../../actions";
import type { BookingSettings } from "../../queries";
import { bookingSettings } from "../../schema";

export function BookingSettingsForm({ settings, assistant }: { settings: BookingSettings; assistant: boolean }) {
  const save = useVersionedSave(settings.version);
  const { form, submit, formError, errorFor, saved, busy } = useActionForm({
    schema: bookingSettings,
    defaultValues: settings,
    action: (values) => save((version) => saveBookingSettingsAction({ ...values, version })),
  });
  const tiers = useFieldArray({ control: form.control, name: "cancellationTiers" });
  const number = (
    name: "quotationValidityDays" | "defaultAdvancePercent" | "balanceDueDays" | "minNoticeDays" | "maxEventsPerDay" | "ideasPerCustomer" | "ideasPerDay",
    label: string,
    help: string,
    optional = false,
  ) => (
    <Field label={label} help={help} optional={optional} error={errorFor(name)}>
      <Input inputMode="numeric" className="max-w-32" {...form.register(name)} />
    </Field>
  );
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      {number("quotationValidityDays", "Days a quotation stays valid", "After this, the customer has to ask for a new price.")}
      {number("defaultAdvancePercent", "Advance payment in %", "The part of the price you suggest as advance. You can change it for each booking.")}
      {number("balanceDueDays", "Days before the event by which the rest must be paid", "0 means on the day of the event. Customers get a reminder, and you see who is late.")}
      {number("minNoticeDays", "Days of notice you need", "Customers cannot ask for an event sooner than this.")}
      {number("maxEventsPerDay", "Events you can take on one day", "Leave empty for no limit. On a full day customers can still ask, and you are warned.", true)}
      <Field label="Terms under every quotation, in English" optional help="You can change them for a single quotation." error={errorFor("termsEn")}>
        <Textarea rows={5} {...form.register("termsEn")} />
      </Field>
      <Field label="Terms under every quotation, in Bengali" optional help="If this is empty, customers who read Bengali see the English terms." error={errorFor("termsBn")}>
        <Textarea rows={5} lang="bn" {...form.register("termsBn")} />
      </Field>
      <fieldset className="flex flex-col gap-3">
        <legend className="font-medium">Usual cancellation charge</legend>
        <p className="text-small text-charcoal-muted">When you cancel a booking, the charge is proposed from these lines. You decide the amount every time.</p>
        <ul className="flex flex-col gap-3">
          {tiers.fields.map((row, i) => (
            <li key={row.id} className="flex items-start gap-3">
              <Field label="Days before the event, at least" error={errorFor(`cancellationTiers.${i}.daysBefore`)} className="flex-1">
                <Input inputMode="numeric" {...form.register(`cancellationTiers.${i}.daysBefore`)} />
              </Field>
              <Field label="Charge in %" error={errorFor(`cancellationTiers.${i}.percent`)} className="flex-1">
                <Input inputMode="numeric" {...form.register(`cancellationTiers.${i}.percent`)} />
              </Field>
              <IconButton type="button" label={`Remove line ${i + 1}`} className="mt-6.5" onClick={() => tiers.remove(i)}>
                <XIcon />
              </IconButton>
            </li>
          ))}
        </ul>
        <Button type="button" variant="secondary" size="sm" className="self-start" onClick={() => tiers.append({ daysBefore: "", percent: "" })}>
          <PlusIcon aria-hidden="true" />
          Add a line
        </Button>
      </fieldset>
      <Controller
        control={form.control}
        name="vendorPhoneShareDefault"
        render={({ field }) => (
          <CheckField
            label="Vendors may see the customer’s phone number"
            help="Only after the booking is confirmed and they have the job. You can change it for each vendor on a booking."
            value={field.value}
            onValueChange={field.onChange}
          />
        )}
      />
      <fieldset className="flex flex-col gap-4">
        <legend className="mb-1 font-medium">Food tasting</legend>
        <Controller
          control={form.control}
          name="tastingCharge"
          render={({ field: { onChange, ...field } }) => (
            <Field label="Usual charge" optional help="Customers read it before they ask. 0 means it costs nothing. If it is empty, you decide each time." error={errorFor("tastingCharge")}>
              <MoneyInput {...field} onValueChange={onChange} />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="tastingDeducted"
          render={({ field }) => (
            <CheckField
              label="Take it off the final bill"
              help="If this is off, a tasting comes on top of the price of the event. A change counts for new requests, not for those already sent."
              value={field.value}
              onValueChange={field.onChange}
            />
          )}
        />
      </fieldset>
      <fieldset className="flex flex-col gap-4">
        <legend className="mb-1 font-medium">Ideas from AI in the design studio</legend>
        <p className="text-small text-charcoal-muted">
          {assistant
            ? "Customers can ask an outside AI service for an idea. When a limit is reached, they get the theme planner instead."
            : "No AI service is set up, so customers get the theme planner. These limits count from the day one is set up."}
        </p>
        {number("ideasPerCustomer", "Ideas for one customer in a day", "0 switches the AI off. Customers then get the theme planner.")}
        {number("ideasPerDay", "Ideas for all customers together in a day", "Keeps you inside the free amount of the service.")}
      </fieldset>
      <FormEnd label="Save settings" busy={busy} saved={saved} invalid={Object.keys(form.formState.errors).length > 0} formError={formError} />
    </form>
  );
}
