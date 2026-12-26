import { formatINR } from "@/core/money";
import type { Translate } from "@/lib/i18n/translator";
import type { Text2 } from "@/modules/catalog/dto";
import type { QuotationForAnswer } from "../queries";

/** QT-03: what is different from the quotation the customer knows, before they read the new one. */
export function Differences({ offer, locale, t }: { offer: QuotationForAnswer; locale: "en" | "bn"; t: Translate }) {
  const say = (text: Text2) => text[locale] || text.en;
  const now = offer.quotation.document;
  const before = offer.totalBeforePaise!;
  const total = now.totals.totalPaise;
  const removed = offer.changes.filter((c) => c.change === "removed");
  const same = offer.changes.length === 0 && offer.dishesAdded.length === 0 && offer.dishesRemoved.length === 0 && offer.guestsBefore === null;
  const lists = [
    { title: t("changes.linesRemoved"), items: removed.map((c) => (c.beforePaise === null ? say(c.label) : `${say(c.label)} (${formatINR(c.beforePaise)})`)) },
    { title: t("changes.dishesAdded"), items: offer.dishesAdded.map(say) },
    { title: t("changes.dishesRemoved"), items: offer.dishesRemoved.map(say) },
  ].filter((l) => l.items.length > 0);
  return (
    <section className="flex flex-col gap-3 rounded-panel bg-warning-bg p-5">
      <h2 className="font-display text-h4 text-forest">{t("changes.title", { number: offer.previousNumber! })}</h2>
      <p>
        {total === before ? t("changes.sameTotal") : t("changes.total", { before: formatINR(before), after: formatINR(total) })}{" "}
        {offer.guestsBefore === null ? "" : t("changes.guests", { before: offer.guestsBefore, after: now.event.guests })}
        {same ? t("changes.none") : ""}
      </p>
      {lists.map((l) => (
        <div key={l.title}>
          <h3 className="font-medium">{l.title}</h3>
          <p>{l.items.join(", ")}</p>
        </div>
      ))}
    </section>
  );
}
