"use client";

import { LanguagesIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/lib/i18n/navigation";
import type { Locale } from "@/lib/i18n/routing";
import { cn } from "@/lib/utils";

/**
 * Switches between English and Bengali and keeps the same page (PUB-21). It is a real link, so it
 * works without JavaScript; next-intl stores the choice in the NEXT_LOCALE cookie. The label is
 * written in the other language ("বাংলায় দেখুন" / "View in English") and tagged with its `lang`.
 * On forest or emerald surfaces it turns ivory.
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
      className={cn(
        "inline-flex min-h-11 items-center gap-2 rounded-pill px-3 text-body font-medium text-forest hover:bg-forest/6",
        "in-[.surface-forest]:text-ivory in-[.surface-forest]:hover:bg-ivory/8 in-[.surface-emerald]:text-ivory in-[.surface-emerald]:hover:bg-ivory/8",
        className,
      )}
    >
      <LanguagesIcon className="size-5" aria-hidden="true" />
      {t("switchTo")}
    </Link>
  );
}
