"use client";

import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import { Controller } from "react-hook-form";
import { FormMessage } from "@/components/forms/form-message";
import { PasswordInput } from "@/components/forms/password-input";
import { useActionForm } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { SERVICE_KEYS } from "@/core/service-types";
import { Link } from "@/lib/i18n/navigation";
import { registerCustomerAction, registerVendorAction } from "../actions";
import { customerRegistration, vendorRegistration } from "../schema";

/** Consent is never ticked in advance (SEC-12). The policy opens in a new tab so the form is kept. */
function ConsentField({
  checked,
  onChange,
  error,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string;
}) {
  const t = useTranslations("auth.fields");
  const id = React.useId();
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex min-h-11 items-center gap-3">
        <Checkbox
          id={id}
          checked={checked}
          onCheckedChange={(value) => onChange(value === true)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
        />
        <label htmlFor={id} className="text-body">
          {t("consentBefore")}{" "}
          <Link href="/privacy" target="_blank" className="font-medium text-forest underline underline-offset-4">
            {t("consentLink")}
          </Link>
        </label>
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-small font-medium text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function CustomerRegisterForm() {
  const t = useTranslations("auth");
  const locale = useLocale();
  const { form, submit, formError, errorFor, busy } = useActionForm({
    schema: customerRegistration,
    defaultValues: { name: "", email: "", phone: "", password: "", consent: false },
    action: (values) => registerCustomerAction(values, locale),
  });
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <FormMessage>{formError}</FormMessage>
      <Field label={t("fields.name")} error={errorFor("name")}>
        <Input autoComplete="name" {...form.register("name")} />
      </Field>
      <Field label={t("fields.email")} error={errorFor("email")}>
        <Input type="email" autoComplete="email" {...form.register("email")} />
      </Field>
      <Controller
        control={form.control}
        name="phone"
        render={({ field: { onChange, ...field } }) => (
          <Field label={t("fields.phone")} help={t("fields.phoneHint")} error={errorFor("phone")}>
            <PhoneInput {...field} onValueChange={(raw) => onChange(raw)} />
          </Field>
        )}
      />
      <Field label={t("fields.password")} help={t("fields.passwordHint")} error={errorFor("password")}>
        <PasswordInput autoComplete="new-password" {...form.register("password")} />
      </Field>
      <Controller
        control={form.control}
        name="consent"
        render={({ field }) => (
          <ConsentField checked={field.value} onChange={field.onChange} error={errorFor("consent")} />
        )}
      />
      <Button type="submit" size="lg" loading={busy}>
        {t("register.submit")}
      </Button>
    </form>
  );
}

export function VendorRegisterForm() {
  const t = useTranslations("auth");
  const locale = useLocale();
  const { form, submit, formError, errorFor, busy } = useActionForm({
    schema: vendorRegistration,
    defaultValues: {
      businessName: "",
      name: "",
      email: "",
      phone: "",
      serviceKeys: [],
      areaNotes: "",
      password: "",
      consent: false,
    },
    action: (values) => registerVendorAction(values, locale),
  });
  const servicesId = React.useId();
  const servicesError = errorFor("serviceKeys");
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <FormMessage>{formError}</FormMessage>
      <Field label={t("fields.businessName")} error={errorFor("businessName")}>
        <Input autoComplete="organization" {...form.register("businessName")} />
      </Field>
      <Field label={t("fields.contactPerson")} error={errorFor("name")}>
        <Input autoComplete="name" {...form.register("name")} />
      </Field>
      <Field label={t("fields.email")} error={errorFor("email")}>
        <Input type="email" autoComplete="email" {...form.register("email")} />
      </Field>
      <Controller
        control={form.control}
        name="phone"
        render={({ field: { onChange, ...field } }) => (
          <Field label={t("fields.phone")} error={errorFor("phone")}>
            <PhoneInput {...field} onValueChange={(raw) => onChange(raw)} />
          </Field>
        )}
      />
      <Controller
        control={form.control}
        name="serviceKeys"
        render={({ field }) => (
          <fieldset aria-describedby={servicesError ? `${servicesId}-error` : undefined} className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-body font-medium">{t("fields.services")}</legend>
            <div className="grid gap-x-4 sm:grid-cols-2">
              {SERVICE_KEYS.map((key) => {
                const id = `${servicesId}-${key}`;
                return (
                  <div key={key} className="flex min-h-11 items-center gap-3">
                    <Checkbox
                      id={id}
                      checked={field.value.includes(key)}
                      onCheckedChange={(on) =>
                        field.onChange(on === true ? [...field.value, key] : field.value.filter((k) => k !== key))
                      }
                    />
                    <label htmlFor={id}>{t(`services.${key}`)}</label>
                  </div>
                );
              })}
            </div>
            {servicesError ? (
              <p id={`${servicesId}-error`} role="alert" className="text-small font-medium text-danger">
                {servicesError}
              </p>
            ) : null}
          </fieldset>
        )}
      />
      <Field label={t("fields.areas")} help={t("fields.areasHint")} error={errorFor("areaNotes")}>
        <Textarea className="min-h-20" {...form.register("areaNotes")} />
      </Field>
      <Field label={t("fields.password")} help={t("fields.passwordHint")} error={errorFor("password")}>
        <PasswordInput autoComplete="new-password" {...form.register("password")} />
      </Field>
      <Controller
        control={form.control}
        name="consent"
        render={({ field }) => (
          <ConsentField checked={field.value} onChange={field.onChange} error={errorFor("consent")} />
        )}
      />
      <Button type="submit" size="lg" loading={busy}>
        {t("vendorRegister.submit")}
      </Button>
    </form>
  );
}
