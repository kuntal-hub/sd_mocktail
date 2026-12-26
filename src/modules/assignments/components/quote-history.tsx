"use client";

import { useLocale, useTranslations } from "next-intl";
import { formatDate } from "@/core/dates";
import { formatINR } from "@/core/money";
import type { WorkQuote } from "../queries";

/** Every price that was sent, the newest first. */
export function QuoteHistory({ quotes }: { quotes: WorkQuote[] }) {
  const t = useTranslations("assignment.price");
  const locale = useLocale() === "bn" ? "bn" : "en";
  return (
    <ul className="flex flex-col gap-4">
      {quotes.map((q, i) => (
        <li key={q.rev} className="rounded-panel border border-line bg-white p-4">
          <p className="flex flex-wrap items-baseline justify-between gap-x-4">
            <span className="font-display text-h4 text-forest tabular-nums">{formatINR(q.amountPaise)}</span>
            <span className="text-small text-charcoal-muted">
              {formatDate(new Date(q.submittedAt), locale, "long")}
              {i > 0 && q.status === "submitted" ? null : `, ${t(`statuses.${q.status}`)}`}
            </span>
          </p>
          <dl className="mt-3 flex flex-col gap-1.5">
            {q.breakdown.map((b, n) => (
              <div key={n} className="flex justify-between gap-4">
                <dt className="wrap-anywhere">{b.label}</dt>
                <dd className="shrink-0 tabular-nums">{formatINR(b.amountPaise)}</dd>
              </div>
            ))}
          </dl>
          {q.notes ? <p className="mt-3 whitespace-pre-line wrap-anywhere text-charcoal-muted">{q.notes}</p> : null}
          {q.validUntil ? <p className="mt-1 text-small text-charcoal-muted">{t("validUntil", { date: formatDate(q.validUntil, locale, "long") })}</p> : null}
          {q.answer ? <p className="mt-3 whitespace-pre-line wrap-anywhere">{t("answer", { text: q.answer })}</p> : null}
        </li>
      ))}
    </ul>
  );
}
