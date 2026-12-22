import { render, type RenderOptions } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type * as React from "react";
import { loadMessages } from "@/lib/i18n/messages";
import type { Locale } from "@/lib/i18n/routing";

/** Renders a component inside next-intl with the real messages for the locale. */
export async function renderWithIntl(ui: React.ReactElement, locale: Locale = "en", options?: RenderOptions) {
  const messages = await loadMessages(locale);
  return render(
    <NextIntlClientProvider locale={locale} messages={messages} timeZone="Asia/Kolkata">
      {ui}
    </NextIntlClientProvider>,
    options,
  );
}