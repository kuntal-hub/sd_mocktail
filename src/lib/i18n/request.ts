import { getRequestConfig } from "next-intl/server";
import { locale as rootLocale } from "next/root-params";
import { loadMessages } from "./messages";
import { isLocale, routing, type Locale } from "./routing";
import { TIME_ZONE } from "@/core/dates";

/**
 * Locale resolution order:
 * 1. an explicit override, e.g. getTranslations({ locale }) for an email in the recipient's language;
 * 2. the [locale] root segment (next/root-params) for pages under /en and /bn;
 * 3. the default locale (pages outside [locale], such as /print, pass an explicit locale instead).
 */
export default getRequestConfig(async ({ locale: override }) => {
  let locale: Locale = routing.defaultLocale;
  if (isLocale(override)) {
    locale = override;
  } else {
    let fromSegment: string | undefined;
    try {
      fromSegment = await rootLocale();
    } catch {
      // Not available in server actions and route handlers; they pass an explicit locale.
      fromSegment = undefined;
    }
    if (isLocale(fromSegment)) locale = fromSegment;
  }

  return {
    locale,
    timeZone: TIME_ZONE,
    messages: await loadMessages(locale),
  };
});
