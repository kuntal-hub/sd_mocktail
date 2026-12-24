"use client";

import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import { Controller } from "react-hook-form";
import { FormMessage } from "@/components/forms/form-message";
import { LanguageChoice } from "@/components/forms/language-choice";
import { useActionForm, useErrorText } from "@/components/forms/use-action-form";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Switch } from "@/components/ui/switch";
import { formatDate } from "@/core/dates";
import { useRouter } from "@/lib/i18n/navigation";
import {
  removeAddressAction,
  requestDeletionAction,
  saveAddressAction,
  saveEmailChoicesAction,
  updateDetailsAction,
} from "../actions";
import type { CustomerAddress, CustomerProfile } from "../queries";
import { addressForm, customerDetails } from "../schema";

/** "+919830012345" → "98300 12345", the way people type it. */
export const localPhone = (phone: string) => phone.replace(/^\+91(\d{5})(\d{5})$/, "$1 $2");

export function DetailsForm({ profile }: { profile: CustomerProfile }) {
  const t = useTranslations("account");
  const f = useTranslations("auth.fields");
  const locale = useLocale();
  const router = useRouter();
  const [saved, setSaved] = React.useState(false);
  const { form, submit, formError, errorFor, busy } = useActionForm({
    schema: customerDetails,
    defaultValues: {
      name: profile.name,
      phone: localPhone(profile.phone),
      locale: profile.locale,
      version: profile.version,
    },
    action: (values) => {
      setSaved(false);
      // The page was refreshed after the last save, so this is always the newest version seen.
      return updateDetailsAction({ ...values, version: profile.version });
    },
    onSuccess: (chosen) => {
      if (chosen !== locale) router.replace("/account/profile", { locale: chosen });
      else setSaved(true);
    },
  });
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      {saved ? <FormMessage tone="success">{t("saved")}</FormMessage> : null}
      <FormMessage>{formError}</FormMessage>
      <Field label={f("name")} error={errorFor("name")}>
        <Input autoComplete="name" {...form.register("name")} />
      </Field>
      <Controller
        control={form.control}
        name="phone"
        render={({ field: { onChange, ...field } }) => (
          <Field label={f("phone")} help={f("phoneHint")} error={errorFor("phone")}>
            <PhoneInput {...field} onValueChange={(raw) => onChange(raw)} />
          </Field>
        )}
      />
      <Field label={f("email")} help={t("details.emailHelp")}>
        <Input type="email" value={profile.email} readOnly className="bg-ivory-deep" />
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

const EMPTY = { id: "", label: "", line1: "", line2: "", area: "", city: "", pin: "", isDefault: false };

export function Addresses({ addresses }: { addresses: CustomerAddress[] }) {
  const t = useTranslations("account.addresses");
  const text = useErrorText();
  const [editing, setEditing] = React.useState<CustomerAddress | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  if (editing) return <AddressForm key={editing.id} address={editing} onClose={() => setEditing(null)} />;
  return (
    <div className="flex flex-col gap-4">
      <FormMessage>{error}</FormMessage>
      {addresses.length === 0 ? (
        <p className="text-charcoal-muted">{t("empty")}</p>
      ) : (
        <ul className="divide-y divide-line rounded-panel border border-line bg-white">
          {addresses.map((a) => (
            <li key={a.id} className="flex flex-col gap-1 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-medium wrap-anywhere">{a.label}</h3>
                {a.isDefault ? <Badge>{t("default")}</Badge> : null}
              </div>
              <p className="wrap-anywhere text-charcoal-muted">
                {[a.line1, a.line2, a.area, [a.city, a.pin].filter(Boolean).join(" ")].filter(Boolean).join(", ")}
              </p>
              <div className="-ml-3 flex flex-wrap">
                <Button variant="quiet" size="sm" aria-label={t("editNamed", { name: a.label })} onClick={() => setEditing(a)}>
                  {t("edit")}
                </Button>
                <ConfirmDialog
                  title={t("removeTitle")}
                  description={t("removeBody", { name: a.label })}
                  confirmLabel={t("remove")}
                  destructive
                  trigger={
                    <Button variant="quiet" size="sm" aria-label={t("removeNamed", { name: a.label })}>
                      {t("remove")}
                    </Button>
                  }
                  onConfirm={async () => {
                    const result = await removeAddressAction(a.id).catch(() => null);
                    setError(result?.ok ? null : text(result ? result.error : { messageKey: "errors.offline" }));
                  }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      <Button variant="secondary" className="self-start" onClick={() => setEditing({ ...EMPTY, isDefault: addresses.length === 0 })}>
        {t("add")}
      </Button>
    </div>
  );
}

function AddressForm({ address, onClose }: { address: CustomerAddress; onClose: () => void }) {
  const t = useTranslations("account.addresses");
  const id = React.useId();
  const { form, submit, formError, errorFor, busy } = useActionForm({
    schema: addressForm,
    defaultValues: address,
    action: saveAddressAction,
    onSuccess: onClose,
  });
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <FormMessage>{formError}</FormMessage>
      <Field label={t("label")} help={t("labelHelp")} error={errorFor("label")}>
        <Input {...form.register("label")} />
      </Field>
      <Field label={t("line1")} error={errorFor("line1")}>
        <Input autoComplete="address-line1" {...form.register("line1")} />
      </Field>
      <Field label={t("line2")} optional error={errorFor("line2")}>
        <Input autoComplete="address-line2" {...form.register("line2")} />
      </Field>
      <Field label={t("area")} optional error={errorFor("area")}>
        <Input {...form.register("area")} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t("city")} error={errorFor("city")}>
          <Input autoComplete="address-level2" {...form.register("city")} />
        </Field>
        <Field label={t("pin")} optional error={errorFor("pin")}>
          <Input inputMode="numeric" autoComplete="postal-code" maxLength={6} {...form.register("pin")} />
        </Field>
      </div>
      <Controller
        control={form.control}
        name="isDefault"
        render={({ field }) => (
          <div className="flex min-h-11 items-center gap-3">
            <Checkbox id={id} checked={field.value} onCheckedChange={(v) => field.onChange(v === true)} />
            <label htmlFor={id}>{t("isDefault")}</label>
          </div>
        )}
      />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={busy}>
          {t("save")}
        </Button>
        <Button type="button" variant="quiet" onClick={onClose}>
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}

/** Switches save at once; the switch goes back if the server did not accept it. */
export function EmailChoices({ initial }: { initial: { updates: boolean; reminders: boolean } }) {
  const t = useTranslations("account");
  const text = useErrorText();
  const id = React.useId();
  const [choices, setChoices] = React.useState(initial);
  const [status, setStatus] = React.useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [busy, start] = React.useTransition();

  const change = (key: "updates" | "reminders", on: boolean) => {
    const before = choices;
    const next = { ...choices, [key]: on };
    setChoices(next);
    setStatus(null);
    start(async () => {
      const result = await saveEmailChoicesAction(next).catch(() => null);
      if (result?.ok) return setStatus({ tone: "success", text: t("saved") });
      setChoices(before);
      setStatus({ tone: "error", text: text(result ? result.error : { messageKey: "errors.offline" }) });
    });
  };

  return (
    <div className="flex flex-col gap-3">
      {(["updates", "reminders"] as const).map((key) => (
        <div key={key} className="flex min-h-11 items-center justify-between gap-4">
          <label htmlFor={`${id}-${key}`}>{t(`emails.${key}`)}</label>
          <Switch
            id={`${id}-${key}`}
            checked={choices[key]}
            disabled={busy}
            onCheckedChange={(on) => change(key, on)}
          />
        </div>
      ))}
      {status ? <FormMessage tone={status.tone}>{status.text}</FormMessage> : null}
    </div>
  );
}

export function DeletionRequest({ requestedAt }: { requestedAt: string | null }) {
  const t = useTranslations("account.deletion");
  const locale = useLocale() as "en" | "bn";
  const text = useErrorText();
  const [error, setError] = React.useState<string | null>(null);
  const [busy, start] = React.useTransition();
  const send = async (requested: boolean) => {
    const result = await requestDeletionAction(requested).catch(() => null);
    setError(result?.ok ? null : text(result ? result.error : { messageKey: "errors.offline" }));
  };
  return (
    <div className="flex flex-col items-start gap-4">
      <FormMessage>{error}</FormMessage>
      {requestedAt ? (
        <>
          <p className="rounded-crisp bg-warning-bg px-3 py-2.5 text-warning">
            {t("pending", { date: formatDate(new Date(requestedAt), locale, "long") })}
          </p>
          <Button variant="secondary" loading={busy} onClick={() => start(() => send(false))}>
            {t("withdraw")}
          </Button>
        </>
      ) : (
        <ConfirmDialog
          title={t("confirmTitle")}
          description={t("confirmBody")}
          confirmLabel={t("ask")}
          destructive
          trigger={<Button variant="secondary">{t("ask")}</Button>}
          onConfirm={() => send(true)}
        />
      )}
    </div>
  );
}
