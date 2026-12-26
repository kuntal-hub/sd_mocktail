"use client";

import { useTranslations } from "next-intl";
import * as React from "react";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { saveGuestAction } from "../actions";
import type { GuestRow } from "../queries";
import { guestForm } from "../schema";

/** One guest or family. A new one clears the fields after saving, so the next name can follow at once. */
export function GuestForm({ eventId, guest, groups, onSaved }: { eventId: string; guest?: GuestRow; groups: string[]; onSaved?: () => void }) {
  const t = useTranslations("guests");
  const list = React.useId();
  const empty = { eventId, id: "", version: 0, name: "", phone: "", group: "", invited: "" };
  const { form, submit, errorFor, formError, busy, saved } = useActionForm({
    schema: guestForm,
    defaultValues: guest
      ? {
          eventId,
          id: guest.id,
          version: guest.version,
          name: guest.name,
          phone: guest.phone.replace(/^\+91/, ""),
          group: guest.group,
          invited: guest.invited ? String(guest.invited) : "",
        }
      : empty,
    action: saveGuestAction,
    onSuccess: (_, values) => {
      if (!guest) {
        form.reset({ ...empty, group: values.group });
        form.setFocus("name");
      }
      onSaved?.();
    },
  });
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <Field label={t("form.name")} help={t("form.nameHelp")} error={errorFor("name")}>
        <Input maxLength={120} autoComplete="off" {...form.register("name")} />
      </Field>
      <Field label={t("form.phone")} optional error={errorFor("phone")}>
        <PhoneInput autoComplete="off" value={form.watch("phone")} onValueChange={(raw) => form.setValue("phone", raw, { shouldValidate: form.formState.isSubmitted })} />
      </Field>
      <Field label={t("form.group")} optional help={t("form.groupHelp")} error={errorFor("group")}>
        <Input maxLength={60} list={list} autoComplete="off" {...form.register("group")} />
      </Field>
      <datalist id={list}>
        {groups.map((g) => (
          <option key={g} value={g} />
        ))}
      </datalist>
      <Field label={t("form.invited")} optional help={t("form.invitedHelp")} error={errorFor("invited")}>
        <Input inputMode="numeric" className="max-w-32" {...form.register("invited")} />
      </Field>
      <FormMessage>{formError}</FormMessage>
      {saved && !guest ? <FormMessage tone="success">{t("saved")}</FormMessage> : null}
      <Button type="submit" loading={busy} className="self-start">
        {guest ? t("save") : t("add")}
      </Button>
    </form>
  );
}
