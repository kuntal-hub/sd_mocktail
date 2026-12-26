"use client";

import { useLocale, useTranslations } from "next-intl";
import { Controller } from "react-hook-form";
import { FormMessage } from "@/components/forms/form-message";
import { useLateActionForm } from "@/components/forms/use-late-action-form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import type { Locale } from "@/lib/i18n/routing";
import { submitContactMessageAction } from "../actions";
import { HiddenField, NO_CHECKS, useBotChecks } from "./bot-checks";
import { DonePanel } from "./done-panel";
import { PrivacyLine } from "./privacy-line";

export function ContactForm() {
  const t = useTranslations("enquiry.contact");
  const locale = useLocale() as Locale;
  const { form, submit, formError, errorFor, saved, busy } = useLateActionForm({
    loadSchema: () => import("../schema").then((m) => m.contactForm),
    defaultValues: { name: "", phone: "", email: "", message: "", locale, ...NO_CHECKS },
    action: submitContactMessageAction,
    onSuccess: () => {
      form.reset();
      checks.startAgain();
    },
  });
  const checks = useBotChecks(form, submit);
  if (saved && !form.formState.isDirty) {
    return (
      <DonePanel title={t("doneTitle")}>
        <p>{t("doneBody")}</p>
      </DonePanel>
    );
  }
  return (
    <form onSubmit={checks.onSubmit} noValidate className="relative flex flex-col gap-5">
      <Field label={t("name")} error={errorFor("name")}>
        <Input autoComplete="name" {...form.register("name")} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Controller
          control={form.control}
          name="phone"
          render={({ field: { onChange, ...field } }) => (
            <Field label={t("phone")} error={errorFor("phone")}>
              <PhoneInput {...field} onValueChange={(raw) => onChange(raw)} />
            </Field>
          )}
        />
        <Field label={t("email")} optional error={errorFor("email")}>
          <Input type="email" autoComplete="email" {...form.register("email")} />
        </Field>
      </div>
      <Field label={t("message")} error={errorFor("message")}>
        <Textarea rows={6} {...form.register("message")} />
      </Field>
      <HiddenField {...form.register("website")} />
      <PrivacyLine />
      <FormMessage>{formError ?? errorFor("elapsedMs") ?? errorFor("website")}</FormMessage>
      <Button type="submit" size="lg" loading={busy} className="self-start">
        {t("send")}
      </Button>
    </form>
  );
}
