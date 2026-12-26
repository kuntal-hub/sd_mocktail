"use client";

import { useTranslations } from "next-intl";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { DatePicker, TimePicker } from "@/components/ui/date-picker";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { toLocalDate } from "@/core/dates";
import { changeDetailsAction } from "../actions";
import { detailsForm, type DetailsFormValues } from "../schema";

/** Date, place, guests and wishes of a plan that was not sent yet. Nothing about money is in it. */
export function DetailsForm({ values }: { values: DetailsFormValues }) {
  const t = useTranslations("family.details");
  const done = useTranslations("family.overview");
  const { form, submit, errorFor, formError, busy, saved } = useActionForm({ schema: detailsForm, defaultValues: values, action: changeDetailsAction });
  const set = (name: "eventDate" | "startTime" | "endTime") => (value: string | null) =>
    form.setValue(name, value ?? "", { shouldDirty: true, shouldValidate: form.formState.isSubmitted });
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <Field label={t("name")} optional error={errorFor("name")}>
        <Input maxLength={100} {...form.register("name")} />
      </Field>
      <Field label={t("date")} optional error={errorFor("eventDate")}>
        <DatePicker value={form.watch("eventDate") || null} min={toLocalDate()} onValueChange={set("eventDate")} />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label={t("startTime")} error={errorFor("startTime")}>
          <TimePicker value={form.watch("startTime") || null} onValueChange={set("startTime")} />
        </Field>
        <Field label={t("endTime")} error={errorFor("endTime")}>
          <TimePicker value={form.watch("endTime") || null} onValueChange={set("endTime")} />
        </Field>
      </div>
      <Field label={t("venue")} optional error={errorFor("venue")}>
        <Input maxLength={150} {...form.register("venue")} />
      </Field>
      <Field label={t("place")} optional error={errorFor("place")}>
        <Input maxLength={200} {...form.register("place")} />
      </Field>
      <Field label={t("guests")} optional error={errorFor("guests")}>
        <Input inputMode="numeric" className="max-w-40" {...form.register("guests")} />
      </Field>
      <Field label={t("notes")} optional error={errorFor("notes")}>
        <Textarea rows={3} maxLength={2000} {...form.register("notes")} />
      </Field>
      <FormMessage>{formError}</FormMessage>
      {saved ? <FormMessage tone="success">{done("saved")}</FormMessage> : null}
      <Button type="submit" loading={busy} className="self-start">
        {t("save")}
      </Button>
    </form>
  );
}
