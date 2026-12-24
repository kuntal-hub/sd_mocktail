"use client";

import { FormMessage } from "@/components/forms/form-message";
import { useActionForm } from "@/components/forms/use-action-form";
import { useVersionedSave } from "@/components/forms/use-versioned-save";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { saveBookingSettingsAction } from "../../actions";
import type { BookingSettings } from "../../queries";
import { bookingSettings } from "../../schema";

export function BookingSettingsForm({ settings }: { settings: BookingSettings }) {
  const save = useVersionedSave(settings.version);
  const { form, submit, formError, errorFor, saved, busy } = useActionForm({
    schema: bookingSettings,
    defaultValues: settings,
    action: (values) => save((version) => saveBookingSettingsAction({ ...values, version })),
  });
  const number = (
    name: "quotationValidityDays" | "defaultAdvancePercent" | "minNoticeDays" | "maxEventsPerDay",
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
      {saved ? <FormMessage tone="success">Saved.</FormMessage> : null}
      <FormMessage>{formError}</FormMessage>
      {number("quotationValidityDays", "Days a quotation stays valid", "After this, the customer has to ask for a new price.")}
      {number("defaultAdvancePercent", "Advance payment in %", "The part of the price you suggest as advance. You can change it for each booking.")}
      {number("minNoticeDays", "Days of notice you need", "Customers cannot ask for an event sooner than this.")}
      {number("maxEventsPerDay", "Events you can take on one day", "Leave empty for no limit.", true)}
      <Button type="submit" loading={busy} className="self-start">
        Save settings
      </Button>
    </form>
  );
}
