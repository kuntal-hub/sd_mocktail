"use client";

import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import { Controller } from "react-hook-form";
import { DecisionButton } from "@/components/admin/decision-button";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm } from "@/components/forms/use-action-form";
import { StatusPill, type StatusTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DatePicker, TimePicker } from "@/components/ui/date-picker";
import { Field } from "@/components/ui/field";
import { formatDate, formatTime, type LocalDate } from "@/core/dates";
import type { TastingStatus } from "@/core/tastings";
import { receiptPath } from "@/modules/payments/paths";
import { acceptTastingAction, askAnotherTimeAction, cancelTastingAction } from "../actions";
import type { MyTasting } from "../queries";
import { anotherTime } from "../schema";
import { Charge } from "./charge";

const TONES: Record<TastingStatus, StatusTone> = { requested: "pending", proposed: "warning", approved: "success", declined: "danger", completed: "neutral", cancelled: "neutral" };
const OPEN: ReadonlySet<TastingStatus> = new Set(["requested", "proposed", "approved"]);

export function MyTastings({ items, from }: { items: MyTasting[]; from: LocalDate }) {
  return (
    <ul className="max-w-3xl divide-y divide-line border-y border-line">
      {items.map((item) => (
        <Tasting key={`${item.id}${item.version}`} item={item} from={from} />
      ))}
    </ul>
  );
}

function Tasting({ item, from }: { item: MyTasting; from: LocalDate }) {
  const t = useTranslations("tasting");
  const locale = useLocale() === "bn" ? "bn" : "en";
  const ref = { id: item.id, version: item.version };
  const slotText = (s: { date: string; time: string }) => t("slot", { date: formatDate(s.date, locale, "full"), time: formatTime(s.time, locale) });
  const open = OPEN.has(item.status);
  const facts = [
    item.kitchen === null ? t("ownKitchen") : item.kitchen || t("goneKitchen"),
    t("people", { count: item.participants }),
    item.booking ? `${item.booking.event[locale] || item.booking.event.en}, ${item.booking.number}` : "",
  ];
  return (
    <li className="flex flex-col items-start gap-2 py-5">
      <StatusPill tone={TONES[item.status]}>{t(`status.${item.status}`)}</StatusPill>
      <h3 className="font-display text-h4 wrap-anywhere text-forest">{item.proposed ? t("suggest", { slot: slotText(item.proposed) }) : slotText(item)}</h3>
      {item.proposed ? <p className="text-charcoal-muted">{t("wished", { slot: slotText(item) })}</p> : null}
      <p className="wrap-anywhere">{facts.filter(Boolean).join(" · ")}</p>
      {item.dishes.length > 0 ? <p className="wrap-anywhere">{t("dishes", { names: item.dishes.map((d) => d[locale] || d.en).join(", ") })}</p> : null}
      {item.note ? <p className="wrap-anywhere whitespace-pre-line text-charcoal-muted">{item.note}</p> : null}
      {item.answer ? <p className="wrap-anywhere whitespace-pre-line">{t("answer", { text: item.answer })}</p> : null}
      {open || item.paymentId ? (
        <p>
          <Charge chargePaise={item.chargePaise} deducted={item.deducted} />
        </p>
      ) : null}
      {item.paymentId ? (
        <p className="flex flex-wrap items-center gap-x-4">
          {t("paid")}
          <a href={receiptPath(item.paymentId)} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center font-medium text-forest underline underline-offset-4">
            {t("receipt")}
          </a>
        </p>
      ) : null}
      {open ? (
        <div className="mt-2 flex w-full flex-wrap items-start gap-3">
          {item.status === "proposed" ? (
            <>
              <DecisionButton
                label={t("accept")}
                title={slotText(item.proposed ?? item)}
                description={<Charge chargePaise={item.chargePaise} deducted={item.deducted} />}
                done={t("accepted")}
                action={() => acceptTastingAction(ref)}
              />
              <AnotherTime item={item} from={from} />
            </>
          ) : null}
          {item.paymentId ? (
            <p className="text-small text-charcoal-muted">{t("cannotCancel")}</p>
          ) : (
            <DecisionButton label={t("cancel")} title={t("cancel")} description={t("cancelBody")} done={t("cancelled")} secondary action={() => cancelTastingAction(ref)} />
          )}
        </div>
      ) : null}
    </li>
  );
}

function AnotherTime({ item, from }: { item: MyTasting; from: LocalDate }) {
  const t = useTranslations("tasting");
  const [open, setOpen] = React.useState(false);
  const { form, submit, errorFor, formError, busy } = useActionForm({
    schema: anotherTime,
    defaultValues: { id: item.id, version: item.version, date: "", time: "" },
    action: askAnotherTimeAction,
  });
  if (!open) {
    return (
      <Button variant="secondary" onClick={() => setOpen(true)}>
        {t("another")}
      </Button>
    );
  }
  return (
    <form onSubmit={submit} noValidate className="flex w-full max-w-xl flex-col gap-4 rounded-panel border border-line bg-white p-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Controller
          control={form.control}
          name="date"
          render={({ field }) => (
            <Field label={t("form.date")} error={errorFor("date")}>
              <DatePicker value={field.value || null} onValueChange={(d) => field.onChange(d ?? "")} min={from} />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="time"
          render={({ field }) => (
            <Field label={t("form.time")} error={errorFor("time")}>
              <TimePicker value={field.value || null} onValueChange={(v) => field.onChange(v ?? "")} minTime="08:00" maxTime="21:00" step={30} />
            </Field>
          )}
        />
      </div>
      <FormMessage>{formError}</FormMessage>
      <Button type="submit" loading={busy} className="self-start">
        {t("sendAnother")}
      </Button>
    </form>
  );
}
