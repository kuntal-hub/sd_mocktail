"use client";

import { useTranslations } from "next-intl";
import * as React from "react";
import { Controller } from "react-hook-form";
import { CheckList } from "@/components/admin/fields";
import { FormMessage } from "@/components/forms/form-message";
import { ServiceChoice } from "@/components/forms/service-choice";
import { useActionForm, useErrorText } from "@/components/forms/use-action-form";
import { useVersionedSave } from "@/components/forms/use-versioned-save";
import { Badge, StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import type { ServiceKey } from "@/core/service-types";
import { requestServicesAction, updateAreasAction, withdrawServicesAction } from "../actions";
import type { ServiceRequest } from "../queries";
import { areasForm, servicesForm } from "../schema";
import { REVIEW_TONES } from "./vendor-rates";

/** The vendor's services, and the request to change them (VEN-04). */
export function MyServices({ services, request }: { services: ServiceKey[]; request: ServiceRequest | null }) {
  const t = useTranslations("vendor.services");
  const review = useTranslations("vendor.review");
  const names = useTranslations("auth.services");
  const text = useErrorText();
  const [asking, setAsking] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  async function withdraw() {
    setBusy(true);
    const result = await withdrawServicesAction().catch(() => null);
    setBusy(false);
    setError(result?.ok ? null : text(result ? result.error : { messageKey: "errors.offline" }));
  }

  return (
    <div className="flex flex-col gap-5">
      <ul className="flex flex-wrap gap-2">
        {services.map((key) => (
          <li key={key}>
            <Badge className="whitespace-normal">{names(key)}</Badge>
          </li>
        ))}
      </ul>
      {request && !asking ? (
        <div className="flex flex-col items-start gap-2 rounded-panel border border-line bg-white p-4">
          <StatusPill tone={REVIEW_TONES[request.status]}>{review(request.status)}</StatusPill>
          <p>{t("requested", { services: request.serviceKeys.map((k) => names(k)).join(", ") })}</p>
          {request.reason ? <p className="wrap-anywhere">{t("reason", { reason: request.reason })}</p> : null}
          <FormMessage>{error}</FormMessage>
          <Button variant="quiet" size="sm" className="-ml-3" loading={busy} onClick={withdraw}>
            {t(request.status === "pending" ? "withdraw" : "clear")}
          </Button>
        </div>
      ) : null}
      {asking ? (
        <AskForServices services={services} onClose={() => setAsking(false)} />
      ) : (
        <Button variant="secondary" className="self-start" onClick={() => setAsking(true)}>
          {t("change")}
        </Button>
      )}
    </div>
  );
}

function AskForServices({ services, onClose }: { services: ServiceKey[]; onClose: () => void }) {
  const t = useTranslations("vendor.services");
  const { form, submit, formError, errorFor, busy } = useActionForm({
    schema: servicesForm,
    defaultValues: { serviceKeys: services },
    action: requestServicesAction,
    onSuccess: onClose,
  });
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <FormMessage>{formError}</FormMessage>
      <Controller
        control={form.control}
        name="serviceKeys"
        render={({ field }) => (
          <ServiceChoice value={field.value} onChange={field.onChange} error={errorFor("serviceKeys")} legend={t("ask")} />
        )}
      />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={busy}>
          {t("send")}
        </Button>
        <Button type="button" variant="quiet" disabled={busy} onClick={onClose}>
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}

export function AreasForm({
  areaNotes,
  zoneIds,
  zones,
  version,
}: {
  areaNotes: string;
  zoneIds: string[];
  zones: { id: string; name: string }[];
  version: number;
}) {
  const t = useTranslations("vendor.areas");
  const save = useVersionedSave(version);
  const { form, submit, formError, errorFor, saved, busy } = useActionForm({
    schema: areasForm,
    defaultValues: { areaNotes, zoneIds: zoneIds.filter((id) => zones.some((z) => z.id === id)), version },
    action: (values) => save((v) => updateAreasAction({ ...values, version: v })),
  });
  return (
    <form onSubmit={submit} noValidate className="flex max-w-xl flex-col gap-5">
      {saved ? <FormMessage tone="success">{t("saved")}</FormMessage> : null}
      <FormMessage>{formError}</FormMessage>
      {zones.length > 0 ? (
        <Controller
          control={form.control}
          name="zoneIds"
          render={({ field }) => (
            <CheckList legend={t("zones")} help={t("zonesHelp")} options={zones} value={field.value} onValueChange={field.onChange} />
          )}
        />
      ) : null}
      <Field label={t("label")} help={t("help")} error={errorFor("areaNotes")}>
        <Textarea rows={4} {...form.register("areaNotes")} />
      </Field>
      <Button type="submit" loading={busy} className="self-start">
        {t("save")}
      </Button>
    </form>
  );
}
