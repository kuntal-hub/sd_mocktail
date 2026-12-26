"use client";

import { type AbstractIntlMessages, NextIntlClientProvider, useLocale, useMessages } from "next-intl";
import type * as React from "react";

/** Adds texts to those the page already has, so nothing is sent twice. Used by AreaMessages. */
export function MergedMessages({ messages, children }: { messages: AbstractIntlMessages; children: React.ReactNode }) {
  const locale = useLocale();
  const outer = useMessages() as AbstractIntlMessages;
  const merged = { ...outer };
  for (const [name, texts] of Object.entries(messages)) {
    const before = outer[name];
    merged[name] = typeof before === "object" && typeof texts === "object" ? { ...before, ...texts } : texts;
  }
  return <NextIntlClientProvider locale={locale} messages={merged as never}>{children}</NextIntlClientProvider>;
}
