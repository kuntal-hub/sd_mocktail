"use client";

import { CalendarIcon, ClockIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import type { DateRange, Matcher } from "react-day-picker";
import { formatDate, isLocalDate, type LocalDate, type LocalTime } from "@/core/dates";
import { cn } from "@/lib/utils";
import { fieldBase } from "./input";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

/**
 * Date, date-range and time pickers (DESIGN-SYSTEM §6.1). Values are LocalDate "YYYY-MM-DD" and
 * LocalTime "HH:mm" in Asia/Kolkata, never Date objects, so a date cannot shift by a day.
 * `min` and `blocked` stop past or unavailable dates from being chosen; the server checks again.
 */

const loadCalendar = () => import("./calendar");
const LazyCalendar = React.lazy(() => loadCalendar().then((m) => ({ default: m.Calendar })));

/** The month is fetched when somebody turns to the field, so a page with a form does not wait for it (D-243). */
function Calendar(props: React.ComponentProps<typeof LazyCalendar>) {
  return (
    <React.Suspense fallback={<div className="h-96 w-83" aria-busy="true" />}>
      <LazyCalendar {...props} />
    </React.Suspense>
  );
}
const early = { onPointerEnter: () => void loadCalendar(), onFocus: () => void loadCalendar() };

/** A LocalDate as a Date at noon in Kolkata, so the calendar shows the same day everywhere. */
function toDate(d: LocalDate): Date {
  return new Date(`${d}T12:00:00+05:30`);
}

function fromDate(d: Date): LocalDate {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

function disabledMatchers(min?: LocalDate, max?: LocalDate, blocked?: LocalDate[]): Matcher[] {
  const out: Matcher[] = [];
  if (min) out.push({ before: toDate(min) });
  if (max) out.push({ after: toDate(max) });
  if (blocked?.length) out.push(blocked.filter(isLocalDate).map(toDate));
  return out;
}

const triggerClass = cn(fieldBase, "flex h-11 items-center gap-2 py-2 text-left tabular-nums");

interface Common {
  id?: string;
  min?: LocalDate;
  max?: LocalDate;
  blocked?: LocalDate[];
  disabled?: boolean;
  className?: string;
  placeholder?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}

export function DatePicker({
  value,
  onValueChange,
  min,
  max,
  blocked,
  className,
  placeholder,
  ...rest
}: Common & { value: LocalDate | null; onValueChange: (value: LocalDate | null) => void }) {
  const locale = useLocale() as "en" | "bn";
  const t = useTranslations("ui");
  const [open, setOpen] = React.useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className={cn(triggerClass, !value && "text-charcoal-muted", className)} {...early} {...rest}>
          <CalendarIcon className="size-4 shrink-0 text-charcoal-muted" aria-hidden="true" />
          <span className="truncate">{value ? formatDate(value, locale, "long") : (placeholder ?? t("pickDate"))}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0">
        <Calendar
          mode="single"
          selected={value ? toDate(value) : undefined}
          defaultMonth={value ? toDate(value) : min ? toDate(min) : undefined}
          disabled={disabledMatchers(min, max, blocked)}
          onSelect={(d) => {
            onValueChange(d ? fromDate(d) : null);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

export interface LocalDateRange {
  from: LocalDate | null;
  to: LocalDate | null;
}

export function DateRangePicker({
  value,
  onValueChange,
  min,
  max,
  blocked,
  className,
  placeholder,
  ...rest
}: Common & { value: LocalDateRange; onValueChange: (value: LocalDateRange) => void }) {
  const locale = useLocale() as "en" | "bn";
  const t = useTranslations("ui");
  const selected: DateRange | undefined = value.from ? { from: toDate(value.from), to: value.to ? toDate(value.to) : undefined } : undefined;
  const label = value.from
    ? `${formatDate(value.from, locale, "medium")}${value.to && value.to !== value.from ? ` – ${formatDate(value.to, locale, "medium")}` : ""}`
    : (placeholder ?? t("pickDateRange"));
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className={cn(triggerClass, !value.from && "text-charcoal-muted", className)} {...early} {...rest}>
          <CalendarIcon className="size-4 shrink-0 text-charcoal-muted" aria-hidden="true" />
          <span className="truncate">{label}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0">
        <Calendar
          mode="range"
          selected={selected}
          numberOfMonths={1}
          defaultMonth={selected?.from ?? (min ? toDate(min) : undefined)}
          disabled={disabledMatchers(min, max, blocked)}
          onSelect={(r) => onValueChange({ from: r?.from ? fromDate(r.from) : null, to: r?.to ? fromDate(r.to) : null })}
        />
      </PopoverContent>
    </Popover>
  );
}

/**
 * Time in 15-minute steps (configurable), shown as 12-hour time with Western digits in both
 * languages. A plain listbox: fast on phones and fully keyboard operable.
 */
export function TimePicker({
  value,
  onValueChange,
  step = 15,
  minTime = "00:00",
  maxTime = "23:45",
  className,
  placeholder,
  disabled,
  ...rest
}: Omit<Common, "min" | "max" | "blocked"> & {
  value: LocalTime | null;
  onValueChange: (value: LocalTime | null) => void;
  step?: number;
  minTime?: LocalTime;
  maxTime?: LocalTime;
}) {
  const t = useTranslations("ui");
  const options = React.useMemo(() => {
    const toMin = (v: string) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5));
    const out: { value: LocalTime; label: string }[] = [];
    for (let m = toMin(minTime); m <= toMin(maxTime); m += step) {
      const h = Math.floor(m / 60);
      const mm = m % 60;
      const v = `${String(h).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
      const h12 = h % 12 === 0 ? 12 : h % 12;
      out.push({ value: v, label: `${h12}:${String(mm).padStart(2, "0")} ${h < 12 ? t("am") : t("pm")}` });
    }
    return out;
  }, [minTime, maxTime, step, t]);
  return (
    <div className={cn("relative w-full", className)}>
      <ClockIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-charcoal-muted" aria-hidden="true" />
      <select
        value={value ?? ""}
        disabled={disabled}
        onChange={(e) => onValueChange(e.target.value || null)}
        className={cn(triggerClass, "appearance-none pl-9", !value && "text-charcoal-muted")}
        {...rest}
      >
        <option value="">{placeholder ?? t("pickTime")}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}
