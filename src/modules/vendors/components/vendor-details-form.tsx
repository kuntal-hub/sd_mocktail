"use client";

import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import { Controller } from "react-hook-form";
import { FormMessage } from "@/components/forms/form-message";
import { LanguageChoice } from "@/components/forms/language-choice";
import { useActionForm } from "@/components/forms/use-action-form";
import { useVersionedSave } from "@/components/forms/use-versioned-save";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Textarea } from "@/components/ui/textarea";
import { localPhone } from "@/core/validation";
import { useRouter } from "@/lib/i18n/navigation";
import { updateVendorDetailsAction } from "../actions";
import type { VendorProfile } from "../queries";
import { vendorDetails } from "../schema";

export function VendorDetailsForm({ profile, language }: { profile: VendorProfile; language: "en" | "bn" }) {
  const t = useTranslations("account");
  const f = useTranslations("auth.fields");
  const locale = useLocale();
  const router = useRouter();
  const [saved, setSaved] = React.useState(false);
  const save = useVersionedSave(profile.version);
  const { form, submit, formError, errorFor, busy } = useActionForm({
    schema: vendorDetails,
    defaultValues: {
      contactPerson: profile.contactPerson,
      phone: localPhone(profile.phone),
      areaNotes: profile.areaNotes,
      locale: language,
      version: profile.version,
    },
    action: (values) => {
      setSaved(false);
      return save((version) => updateVendorDetailsAction({ ...values, version }));
    },
    onSuccess: (chosen) => {
      if (chosen !== locale) router.replace("/vendor/profile", { locale: chosen });
      else setSaved(true);
    },
  });
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      {saved ? <FormMessage tone="success">{t("saved")}</FormMessage> : null}
      <FormMessage>{formError}</FormMessage>
      <Field label={f("contactPerson")} error={errorFor("contactPerson")}>
        <Input autoComplete="name" {...form.register("contactPerson")} />
      </Field>
      <Controller
        control={form.control}
        name="phone"
        render={({ field: { onChange, ...field } }) => (
          <Field label={f("phone")} error={errorFor("phone")}>
            <PhoneInput {...field} onValueChange={(raw) => onChange(raw)} />
          </Field>
        )}
      />
      <Field label={f("email")} help={t("details.emailHelp")}>
        <Input type="email" value={profile.email} readOnly className="bg-ivory-deep" />
      </Field>
      <Field label={f("areas")} help={f("areasHint")} error={errorFor("areaNotes")}>
        <Textarea rows={3} {...form.register("areaNotes")} />
      </Field>
      <Controller
        control={form.control}
        name="locale"
        render={({ field }) => <LanguageChoice value={field.value} onChange={field.onChange} />}
      />
      <Button type="submit" loading={busy} className="self-start">
        {t("save")}
      </Button>
    </form>
  );
}
