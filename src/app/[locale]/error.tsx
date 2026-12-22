"use client";

import { useTranslations } from "next-intl";

function digestOf(error: unknown): string {
  if (error instanceof Error && "digest" in error && typeof error.digest === "string") {
    return error.digest;
  }
  return "-";
}

/**
 * Unexpected errors on public, customer and vendor pages (ARCHITECTURE §8). The message is
 * translated and carries a reference code; no technical details or personal data are shown.
 */
export default function LocaleError({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations();
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-4 px-6 py-16">
      <p role="alert">{t("errors.generic", { requestId: digestOf(error) })}</p>
      <p>
        <button type="button" onClick={() => retry()} className="underline underline-offset-4">
          {t("common.actions.retry")}
        </button>
      </p>
    </main>
  );
}
