"use client";

import { useTranslations } from "next-intl";
import { ChoiceSelect } from "@/components/forms/choice-select";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { askForChangeAction } from "../actions";
import { CHANGE_KINDS, type ChangeKind } from "../constants";
import { changeWish } from "../schema";

/** IMP-07: a wish. The agreed price changes only when the customer accepts a new quotation for it. */
export function ChangeForm({ bookingId }: { bookingId: string }) {
  const t = useTranslations("booking.changes");
  const { form, submit, errorFor, formError, busy, saved } = useActionForm({
    schema: changeWish,
    defaultValues: { bookingId, kind: "" as ChangeKind, guests: "", note: "" },
    action: askForChangeAction,
  });
  const kind = form.watch("kind");
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <Field label={t("kind")} error={errorFor("kind")}>
        <ChoiceSelect
          value={kind}
          onValueChange={(value) => form.setValue("kind", value as ChangeKind, { shouldValidate: form.formState.isSubmitted })}
          options={CHANGE_KINDS.map((k) => ({ value: k, label: t(`kinds.${k}`) }))}
        />
      </Field>
      {kind === "guest_count" ? (
        <Field label={t("guests")} error={errorFor("guests")}>
          <Input inputMode="numeric" className="max-w-40" {...form.register("guests")} />
        </Field>
      ) : null}
      <Field label={t("note")} error={errorFor("note")}>
        <Textarea rows={3} {...form.register("note")} />
      </Field>
      <FormMessage>{formError}</FormMessage>
      {saved ? <FormMessage tone="success">{t("sent")}</FormMessage> : null}
      <Button type="submit" variant="secondary" loading={busy} className="self-start">
        {t("send")}
      </Button>
    </form>
  );
}
