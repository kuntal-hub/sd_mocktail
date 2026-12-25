"use client";

import { useTranslations } from "next-intl";
import * as React from "react";
import { Controller } from "react-hook-form";
import { ChoiceSelect } from "@/components/forms/choice-select";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm, useErrorText } from "@/components/forms/use-action-form";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { StatusPill, type StatusTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { Textarea } from "@/components/ui/textarea";
import { formatINR } from "@/core/money";
import type { ServiceKey } from "@/core/service-types";
import { RATE_UNITS, type RateUnit } from "@/core/vendor-work";
import { submitRateAction, withdrawRateAction } from "../actions";
import type { VendorRate } from "../queries";
import { rateForm } from "../schema";

export const REVIEW_TONES: Record<"pending" | "approved" | "rejected", StatusTone> = {
  pending: "pending",
  approved: "success",
  rejected: "danger",
};

/** "₹12,000 per day" in the reader's language. */
function useRateText() {
  const t = useTranslations("vendor.rates");
  return ({ ratePaise, unit }: { ratePaise: number; unit: RateUnit }) =>
    t("withUnit", { amount: formatINR(ratePaise), unit: t(`units.${unit}`).toLocaleLowerCase() });
}

export function RateCard({ rates, services }: { rates: VendorRate[]; services: ServiceKey[] }) {
  const t = useTranslations("vendor.rates");
  const [adding, setAdding] = React.useState(false);
  const [sent, setSent] = React.useState(false);
  return (
    <div className="flex flex-col gap-5">
      {sent && !adding ? <FormMessage tone="success">{t("sent")}</FormMessage> : null}
      {adding ? (
        <RateFields
          services={services}
          onClose={(done) => {
            setAdding(false);
            setSent(done);
          }}
        />
      ) : (
        <Button className="self-start" onClick={() => setAdding(true)}>
          {t("add")}
        </Button>
      )}
      {rates.length === 0 ? (
        <p className="text-charcoal-muted">{t("empty")}</p>
      ) : (
        <ul className="divide-y divide-line rounded-panel border border-line bg-white">
          {rates.map((rate) => (
            <RateRow key={rate.id} rate={rate} services={services} />
          ))}
        </ul>
      )}
    </div>
  );
}

function RateRow({ rate, services }: { rate: VendorRate; services: ServiceKey[] }) {
  const t = useTranslations("vendor.rates");
  const review = useTranslations("vendor.review");
  const names = useTranslations("auth.services");
  const text = useErrorText();
  const rateText = useRateText();
  const [changing, setChanging] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const name = rate.title;
  const back = rate.status === "pending" ? "withdraw" : "clear";
  if (changing) {
    return (
      <li className="p-4">
        <h3 className="mb-4 font-medium text-forest">{t("changing", { name })}</h3>
        <RateFields rate={rate} services={services} onClose={() => setChanging(false)} />
      </li>
    );
  }
  return (
    <li className="flex flex-col gap-1.5 p-4">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h3 className="font-medium wrap-anywhere">{name}</h3>
          <p className="text-small text-charcoal-muted">{names(rate.serviceKey)}</p>
        </div>
        <StatusPill tone={REVIEW_TONES[rate.status]}>{review(rate.status)}</StatusPill>
      </div>
      <p className="tabular-nums">{rateText(rate)}</p>
      {rate.replaces ? <p className="text-small text-charcoal-muted">{t("instead", { rate: rateText(rate.replaces) })}</p> : null}
      {rate.notes ? <p className="text-small wrap-anywhere whitespace-pre-line text-charcoal-muted">{rate.notes}</p> : null}
      {rate.status === "rejected" && rate.reason ? <p className="wrap-anywhere">{t("reason", { reason: rate.reason })}</p> : null}
      {rate.changeWaiting ? <p className="text-small text-charcoal-muted">{t("changeWaiting")}</p> : null}
      <FormMessage>{error}</FormMessage>
      <div className="-ml-3 flex flex-wrap">
        {rate.status === "approved" && !rate.changeWaiting ? (
          <Button variant="quiet" size="sm" aria-label={t("changeNamed", { name })} onClick={() => setChanging(true)}>
            {t("change")}
          </Button>
        ) : null}
        {rate.status !== "approved" ? (
          <ConfirmDialog
            title={t(`${back}Title`)}
            description={t(`${back}Body`, { name })}
            confirmLabel={t(back)}
            trigger={
              <Button variant="quiet" size="sm" aria-label={t(`${back}Named`, { name })}>
                {t(back)}
              </Button>
            }
            onConfirm={async () => {
              const result = await withdrawRateAction(rate.id).catch(() => null);
              setError(result?.ok ? null : text(result ? result.error : { messageKey: "errors.offline" }));
            }}
          />
        ) : null}
      </div>
    </li>
  );
}

/** A new rate, or a change of an approved one when `rate` is given. */
function RateFields({
  rate,
  services,
  onClose,
}: {
  rate?: VendorRate;
  services: ServiceKey[];
  onClose: (sent: boolean) => void;
}) {
  const t = useTranslations("vendor.rates");
  const names = useTranslations("auth.services");
  const { form, submit, formError, errorFor, busy } = useActionForm({
    schema: rateForm,
    defaultValues: {
      supersedesId: rate?.id ?? "",
      serviceKey: rate?.serviceKey ?? (services.length === 1 ? services[0] : ("" as ServiceKey)),
      title: rate?.title ?? "",
      unit: rate?.unit ?? ("" as RateUnit),
      ratePaise: rate?.ratePaise ?? null,
      notes: rate?.notes ?? "",
    },
    action: submitRateAction,
    onSuccess: () => onClose(true),
  });
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <FormMessage>{formError}</FormMessage>
      <Controller
        control={form.control}
        name="serviceKey"
        render={({ field }) => (
          <Field label={t("service")} error={errorFor("serviceKey")}>
            <ChoiceSelect
              value={field.value}
              onValueChange={field.onChange}
              options={services.map((key) => ({ value: key, label: names(key) }))}
            />
          </Field>
        )}
      />
      <Field label={t("work")} help={t("workHelp")} error={errorFor("title")}>
        <Input {...form.register("title")} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Controller
          control={form.control}
          name="unit"
          render={({ field }) => (
            <Field label={t("unit")} error={errorFor("unit")}>
              <ChoiceSelect
                value={field.value}
                onValueChange={field.onChange}
                options={RATE_UNITS.map((unit) => ({ value: unit, label: t(`units.${unit}`) }))}
              />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="ratePaise"
          render={({ field }) => (
            <Field label={t("amount")} error={errorFor("ratePaise")}>
              <MoneyInput value={field.value} onValueChange={field.onChange} onBlur={field.onBlur} name={field.name} />
            </Field>
          )}
        />
      </div>
      <Field label={t("notes")} help={t("notesHelp")} optional error={errorFor("notes")}>
        <Textarea rows={3} {...form.register("notes")} />
      </Field>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={busy}>
          {t("send")}
        </Button>
        <Button type="button" variant="quiet" disabled={busy} onClick={() => onClose(false)}>
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}
