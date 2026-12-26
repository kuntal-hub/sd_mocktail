import { ChevronRightIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { formatDate, type LocalDate } from "@/core/dates";
import { Link } from "@/lib/i18n/navigation";
import type { EventRow } from "../queries";

/** Events with a booking, or of other people, each one a link to its page. */
export function EventRows({ title, events }: { title: string; events: EventRow[] }) {
  const t = useTranslations("family");
  const locale = useLocale() === "bn" ? "bn" : "en";
  return (
    <section className="mt-10 flex flex-col gap-3">
      <h2 className="font-display text-h3 text-forest">{title}</h2>
      <ul className="divide-y divide-line border-y border-line">
        {events.map((e) => {
          const type = e.eventType && (e.eventType[locale] || e.eventType.en);
          const facts = [e.name ? type : null, e.eventDate ? formatDate(e.eventDate as LocalDate, locale, "full") : t("dateOpen"), e.host ? t("hostedBy", { name: e.host }) : null];
          return (
            <li key={e.id}>
              <Link href={`/account/events/${e.id}`} className="group flex items-center gap-4 py-4">
                <span className="min-w-0 flex-1">
                  <span className="block wrap-anywhere font-display text-h4 text-forest group-hover:underline group-hover:underline-offset-4">{e.name || type || t("unnamed")}</span>
                  <span className="block wrap-anywhere text-charcoal-muted">{facts.filter(Boolean).join(" · ")}</span>
                </span>
                <ChevronRightIcon className="size-5 shrink-0 text-charcoal-muted" aria-hidden="true" />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
