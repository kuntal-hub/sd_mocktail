import { formatDate, formatDateTime, formatTime, type DateStyle, intlLocale } from "@/core/dates";
import { formatINR, type FormatOptions, type Paise } from "@/core/money";
import type { Locale } from "./routing";

/**
 * Formatting bound to one language. Money, dates and numbers use Western digits in both languages so
 * figures copy correctly (§4.3); Bengali month and weekday names are still shown in Bengali.
 */
export interface Formatters {
  money: (paise: Paise, options?: FormatOptions) => string;
  date: (value: Date | string, style?: DateStyle) => string;
  time: (value: Date | string) => string;
  dateTime: (value: Date) => string;
  number: (value: number) => string;
}

export function formatters(locale: Locale): Formatters {
  const numberFormat = new Intl.NumberFormat(intlLocale(locale), { maximumFractionDigits: 2 });
  return {
    money: (paise, options) => formatINR(paise, options),
    date: (value, style) => formatDate(value, locale, style),
    time: (value) => formatTime(value, locale),
    dateTime: (value) => formatDateTime(value, locale),
    number: (value) => numberFormat.format(value),
  };
}

/** Bilingual catalogue text `{ en, bn? }`: Bengali falls back to English (§19.5). */
export function pickL10n(text: { en: string; bn?: string | null } | null | undefined, locale: Locale): string {
  if (!text) return "";
  if (locale === "bn" && text.bn && text.bn.trim() !== "") return text.bn;
  return text.en;
}
