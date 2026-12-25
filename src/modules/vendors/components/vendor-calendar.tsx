"use client";

import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import type { DateRange } from "react-day-picker";
import { FormMessage } from "@/components/forms/form-message";
import { useErrorText } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { formatDate, type LocalDate, toLocalDate } from "@/core/dates";
import { DAY_STATES, type DayState, dayRanges, type MarkedDay } from "@/core/vendor-work";
import { cn } from "@/lib/utils";
import { setAvailabilityAction } from "../actions";

/** Noon in Kolkata, so the calendar shows the same day in every time zone. */
const toDate = (d: LocalDate) => new Date(`${d}T12:00:00+05:30`);

/** Shape as well as colour tells the marks apart: a ring, a filled day, a crossed-out day. */
const LOOK: Record<DayState, string> = {
  available: "[&>button]:ring-2 [&>button]:ring-success [&>button]:ring-inset",
  busy: "[&>button]:bg-warning-bg [&>button]:font-semibold [&>button]:text-warning",
  blocked: "[&>button]:text-danger [&>button]:line-through [&>button]:decoration-2",
};
const SWATCH: Record<DayState, string> = {
  available: "ring-2 ring-success ring-inset",
  busy: "bg-warning-bg font-semibold text-warning",
  blocked: "text-danger line-through decoration-2",
};

export function useDays() {
  const t = useTranslations("vendor.calendar");
  const locale = useLocale() as "en" | "bn";
  return (from: LocalDate, to: LocalDate) =>
    from === to
      ? formatDate(from, locale)
      : t("range", { from: formatDate(from, locale), to: formatDate(to, locale) });
}

export function VendorCalendar({ days, min, max }: { days: MarkedDay[]; min: LocalDate; max: LocalDate }) {
  const t = useTranslations("vendor.calendar");
  const locale = useLocale() as "en" | "bn";
  const text = useErrorText();
  const spoken = useDays();
  const [range, setRange] = React.useState<DateRange | undefined>();
  const [busy, setBusy] = React.useState<DayState | "clear" | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState<{ text: string; warning: string | null } | null>(null);

  const states = React.useMemo(() => new Map(days.map((d) => [d.date, d])), [days]);
  const from = range?.from ? toLocalDate(range.from) : null;
  const to = range?.to ? toLocalDate(range.to) : from;
  const matcher = (state: DayState) => (d: Date) => states.get(toLocalDate(d))?.state === state;

  const describe = (d: Date) => {
    const mark = states.get(toLocalDate(d));
    const state = !mark ? t("unmarked") : mark.fromWork ? t("fromWork") : t(mark.state);
    return `${formatDate(toLocalDate(d), locale, "full")}, ${state}`;
  };

  async function mark(state: DayState | null) {
    if (!from || !to) return;
    setBusy(state ?? "clear");
    setError(null);
    setDone(null);
    const result = await setAvailabilityAction({ from, to, state }).catch(() => null);
    setBusy(null);
    if (!result?.ok) {
      setError(text(result ? result.error : { messageKey: "errors.offline" }));
      return;
    }
    const chosen = spoken(from, to);
    const working = result.data.daysWithWork.map((d) => formatDate(d, locale)).join(", ");
    setDone({
      text: state ? t("saved", { days: chosen, state: t(state) }) : t("cleared", { days: chosen }),
      warning: working ? t("withWork", { days: working }) : null,
    });
    setRange(undefined);
  }

  const hasMark = from && to && days.some((d) => !d.fromWork && d.date >= from && d.date <= to);
  return (
    <div className="flex flex-col gap-5">
      <div className="w-fit max-w-full rounded-panel border border-line bg-white max-sm:-mx-1">
        <Calendar
          mode="range"
          showOutsideDays={false}
          selected={range}
          onSelect={(next) => {
            setRange(next);
            setDone(null);
            setError(null);
          }}
          defaultMonth={toDate(min)}
          startMonth={toDate(min)}
          endMonth={toDate(max)}
          disabled={[{ before: toDate(min) }, { after: toDate(max) }]}
          modifiers={{ available: matcher("available"), busy: matcher("busy"), blocked: matcher("blocked") }}
          modifiersClassNames={LOOK}
          labels={{ labelDayButton: describe }}
          className="p-2 max-sm:[--cell:2.7rem]"
        />
      </div>
      <ul aria-label={t("legend")} className="flex flex-wrap gap-x-5 gap-y-2 text-small">
        {DAY_STATES.map((state) => (
          <li key={state} className="flex items-center gap-2">
            <span aria-hidden="true" className={cn("inline-flex size-8 items-center justify-center rounded-pill", SWATCH[state])}>
              {12}
            </span>
            {t(state)}
          </li>
        ))}
      </ul>
      <div className="flex flex-col gap-3">
        <p aria-live="polite" className="font-medium">
          {from && to ? t("chosen", { days: spoken(from, to) }) : <span className="font-normal text-charcoal-muted">{t("none")}</span>}
        </p>
        <div className="flex flex-wrap gap-3">
          {(
            [
              ["available", "setAvailable"],
              ["busy", "setBusy"],
              ["blocked", "setBlocked"],
            ] as const
          ).map(([state, label]) => (
            <Button
              key={state}
              variant="secondary"
              disabled={!from || busy !== null}
              loading={busy === state}
              onClick={() => mark(state)}
            >
              {t(label)}
            </Button>
          ))}
          {hasMark ? (
            <Button variant="quiet" disabled={busy !== null} loading={busy === "clear"} onClick={() => mark(null)}>
              {t("clear")}
            </Button>
          ) : null}
        </div>
        <FormMessage>{error ?? done?.warning}</FormMessage>
        {done ? <FormMessage tone="success">{done.text}</FormMessage> : null}
      </div>
    </div>
  );
}

/** The same marks as words, grouped into runs of days. */
export function MarkedDays({ days }: { days: MarkedDay[] }) {
  const t = useTranslations("vendor.calendar");
  const spoken = useDays();
  if (days.length === 0) return <p className="text-charcoal-muted">{t("empty")}</p>;
  return (
    <ul className="divide-y divide-line rounded-panel border border-line bg-white">
      {dayRanges(days).map((r) => (
        <li key={r.from} className="flex flex-wrap justify-between gap-x-4 px-4 py-3">
          <span className="tabular-nums">{spoken(r.from, r.to)}</span>
          <span className="text-charcoal-muted">{r.fromWork ? t("fromWork") : t(r.state)}</span>
        </li>
      ))}
    </ul>
  );
}
