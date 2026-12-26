import { ChevronRightIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { formatDate } from "@/core/dates";
import { Link } from "@/lib/i18n/navigation";
import type { MyWorkRow } from "../queries";
import { WorkStatus } from "./work-status";

/** The vendor's work, each one a link. What waits for their answer says so. */
export async function WorkList({ items, locale }: { items: MyWorkRow[]; locale: "en" | "bn" }) {
  const [t, statuses, services] = await Promise.all([getTranslations("assignment"), getTranslations("workflow.assignment"), getTranslations("auth.services")]);
  return (
    <ul className="divide-y divide-line border-y border-line">
      {items.map((w) => (
        <li key={w.id}>
          <Link href={`/vendor/assignments/${w.id}`} className="group flex items-center gap-4 py-4">
            <span className="min-w-0 flex-1">
              <span className="block font-display text-h4 text-forest group-hover:underline group-hover:underline-offset-4">
                {w.eventDate ? formatDate(w.eventDate, locale, "full") : t("noDate")}
              </span>
              <span className="block wrap-anywhere">{[w.event[locale] || w.event.en, w.place].filter(Boolean).join(", ")}</span>
              <span className="block text-small text-charcoal-muted">{w.serviceKeys.map((k) => services(k)).join(", ")}</span>
              <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                <WorkStatus status={w.status}>{statuses(w.status)}</WorkStatus>
                {w.yourTurn ? <span className="text-small font-medium text-warning">{t("yourTurn")}</span> : null}
              </span>
            </span>
            <ChevronRightIcon className="size-5 shrink-0 text-charcoal-muted" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
