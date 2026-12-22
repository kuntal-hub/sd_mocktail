"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useLocale } from "next-intl";
import type * as React from "react";
import { DayPicker, getDefaultClassNames } from "react-day-picker";
import { bn, enIN } from "react-day-picker/locale";
import { TIME_ZONE } from "@/core/dates";
import { cn } from "@/lib/utils";

/**
 * Month calendar (DESIGN-SYSTEM §6.1): Asia/Kolkata, Bengali month and weekday names with Western
 * digits in Bengali (§4.3), 44 px day cells, weeks start on Sunday as on Indian calendars.
 */
function Calendar({ className, classNames, showOutsideDays = true, ...props }: React.ComponentProps<typeof DayPicker>) {
  const locale = useLocale();
  const d = getDefaultClassNames();
  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      locale={locale === "bn" ? bn : enIN}
      numerals="latn"
      timeZone={TIME_ZONE}
      weekStartsOn={0}
      className={cn("w-fit p-3 [--cell:2.75rem]", className)}
      classNames={{
        root: cn("w-fit", d.root),
        months: cn("relative flex flex-col gap-6 md:flex-row", d.months),
        month: cn("flex w-full flex-col gap-3", d.month),
        nav: cn("absolute inset-x-0 top-0 flex items-center justify-between", d.nav),
        button_previous: cn(
          "inline-flex size-(--cell) items-center justify-center rounded-pill text-forest hover:bg-ivory-deep aria-disabled:opacity-40",
          d.button_previous,
        ),
        button_next: cn(
          "inline-flex size-(--cell) items-center justify-center rounded-pill text-forest hover:bg-ivory-deep aria-disabled:opacity-40",
          d.button_next,
        ),
        month_caption: cn("flex h-(--cell) items-center justify-center px-(--cell)", d.month_caption),
        caption_label: cn("font-display text-h4 text-forest", d.caption_label),
        month_grid: cn("border-collapse", d.month_grid),
        weekdays: cn("flex", d.weekdays),
        weekday: cn("w-(--cell) text-caption font-medium text-charcoal-muted", d.weekday),
        week: cn("flex w-full", d.week),
        day: cn("relative size-(--cell) p-0 text-center", d.day),
        day_button: cn(
          "inline-flex size-(--cell) items-center justify-center rounded-pill text-body tabular-nums text-charcoal",
          "hover:bg-ivory-deep",
          d.day_button,
        ),
        selected: "[&>button]:bg-forest [&>button]:text-ivory [&>button]:hover:bg-emerald",
        range_start: "bg-ivory-deep rounded-l-pill",
        range_end: "bg-ivory-deep rounded-r-pill",
        range_middle: "bg-ivory-deep [&>button]:!bg-transparent [&>button]:!text-forest",
        today: "[&>button]:font-semibold [&>button]:underline [&>button]:decoration-gold-ink [&>button]:decoration-2 [&>button]:underline-offset-4",
        outside: "[&>button]:text-charcoal-muted/70",
        disabled: "[&>button]:text-charcoal-muted/50 [&>button]:line-through [&>button]:hover:bg-transparent",
        hidden: "invisible",
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation, className: c }) =>
          orientation === "left" ? <ChevronLeftIcon className={cn("size-5", c)} /> : <ChevronRightIcon className={cn("size-5", c)} />,
      }}
      {...props}
    />
  );
}

export { Calendar };
