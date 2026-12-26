import { useLocale, useTranslations } from "next-intl";
import { AlponaDivider } from "@/components/brand/alpona";
import { formatDate, formatTime, type LocalDate } from "@/core/dates";
import type { Text2 } from "@/modules/catalog/dto";
import { MenuText } from "@/modules/menus/components/menu-text";
import type { SharedEventView } from "../queries";

/** A plan seen through its private link: to read, and nothing else (BME, step 10). */
export function SharedEvent({ event }: { event: SharedEventView }) {
  const t = useTranslations("event.share");
  const b = useTranslations("builder");
  const locale = useLocale() as "en" | "bn";
  const say = (text: Text2) => text[locale] || text.en;
  const time = event.startTime && event.endTime ? t("time", { from: formatTime(event.startTime, locale), to: formatTime(event.endTime, locale) }) : null;
  const facts = [
    event.name && event.eventType ? say(event.eventType) : null,
    event.eventDate ? [formatDate(event.eventDate as LocalDate, locale), time].filter(Boolean).join(", ") : time,
    event.place,
    event.guests > 0 ? b("preview.guests", { count: event.guests }) : null,
    event.theme ? t("theme", { name: say(event.theme) }) : null,
  ].filter(Boolean);
  return (
    <article className="mx-auto flex w-full max-w-lg flex-col gap-8 rounded-panel border border-line bg-ivory px-5 py-8 text-center shadow-float sm:px-10">
      <header className="flex flex-col items-center gap-2">
        <h2 className="font-display text-h2 text-forest">{event.name || (event.eventType ? say(event.eventType) : t("unnamed"))}</h2>
        {facts.map((fact) => (
          <p key={fact}>{fact}</p>
        ))}
        <AlponaDivider className="mt-2 max-w-64 text-gold-ink" />
      </header>
      {event.services.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h3 className="font-display text-h4 text-forest">{t("services")}</h3>
          <ul>
            {event.services.map((s) => (
              <li key={s.en}>{say(s)}</li>
            ))}
          </ul>
        </section>
      ) : null}
      {event.menu.length > 0 ? (
        <MenuText or={b("preview.or")} sections={event.menu.map((s) => ({ title: say(s.title), places: s.places.map((place) => place.map(say)) }))} />
      ) : null}
    </article>
  );
}