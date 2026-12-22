"use client";

import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/lib/i18n/navigation";
import type { Locale } from "@/lib/i18n/routing";

/**
 * Switches between English and Bengali and keeps the same page (PUB-21). It is a real link, so it
 * works without JavaScript; next-intl stores the choice in the NEXT_LOCALE cookie.
 */
export function LanguageSwitch({ className }: { className?: string }) {
  const locale = useLocale() as Locale;
  const pathname = usePathname();
  const t = useTranslations("common.language");
  const other: Locale = locale === "en" ? "bn" : "en";

  return (
    <Link
      href={pathname}
      locale={other}
      hrefLang={other}
      lang={other}
      className={className ?? "underline underline-offset-4"}
    >
      {t("switchTo")}
    </Link>
  );
}
