"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/lib/i18n/navigation";

export function PrivacyLine() {
  const t = useTranslations("enquiry.quote");
  return (
    <p className="text-small text-charcoal-muted">
      {t("privacy")}{" "}
      <Link href="/privacy" target="_blank" className="text-forest underline underline-offset-4">
        {t("privacyLink")}
      </Link>
    </p>
  );
}
