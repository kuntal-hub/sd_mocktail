import { getTranslations } from "next-intl/server";
import type * as React from "react";
import { UrlPicture } from "@/components/site/site-picture";
import { Button } from "@/components/ui/button";
import { PriceDisplay } from "@/components/ui/price/price-display";
import { formatDate } from "@/core/dates";
import type { ServiceKey } from "@/core/service-types";
import { COMPARE_NARROW, type DayMark } from "@/core/vendor-work";
import { Link } from "@/lib/i18n/navigation";
import type { Locale } from "@/lib/i18n/routing";
import { cn } from "@/lib/utils";
import type { Comparison } from "../../compare";
import type { PublicVendor } from "../../public";
import { FeaturedMark } from "./featured-mark";
import { WishVendor } from "./compare-controls";

/**
 * Vendors side by side (CMP-01). Every question is a line of its own above the answers, so two columns
 * fit on a phone; a third is only for wider screens.
 */
export async function CompareTable({
  vendors,
  service,
  state,
  days,
  wishes,
  locale,
}: {
  vendors: PublicVendor[];
  service: ServiceKey;
  state: Comparison;
  days: Map<string, DayMark>;
  /** null: no event is open, so the wish goes along with a quick quote */
  wishes: { eventId: string; vendorIds: string[] } | null;
  locale: Locale;
}) {
  const [t, names] = await Promise.all([getTranslations("compare"), getTranslations("auth.services")]);
  const column = (i: number) => cn("p-3 align-top wrap-anywhere sm:p-4", i > 0 && "border-l border-line", i >= COMPARE_NARROW && "hidden md:table-cell");
  const rows: { key: string; title: string; cell: (v: PublicVendor) => React.ReactNode }[] = [
    { key: "photos", title: t("photos"), cell: (v) => <Photos vendor={v} service={service} locale={locale} none={t("noPhotos")} alt={(number) => t("photo", { number, name: v.name })} /> },
    { key: "about", title: t("about"), cell: (v) => <p className="whitespace-pre-line">{v.summary[locale] || <None />}</p> },
    { key: "services", title: t("services"), cell: (v) => v.serviceKeys.map((k) => names(k)).join(", ") },
    {
      key: "day",
      title: state.date ? t("day", { date: formatDate(state.date, locale, "long") }) : t("dayNoDate"),
      cell: (v) => {
        const day = days.get(v.id) ?? "unknown";
        return state.date ? <span className={cn(day === "free" && "font-medium text-success", day === "taken" && "font-medium text-danger")}>{t(`days.${day}`)}</span> : <span className="text-charcoal-muted">{t("chooseDate")}</span>;
      },
    },
    { key: "areas", title: t("areas"), cell: (v) => v.areas.map((a) => a[locale]).join(", ") || <span className="text-charcoal-muted">{t("noAreas")}</span> },
    {
      key: "price",
      title: t("price"),
      cell: (v) => {
        const price = v.prices.find((p) => p.serviceKey === service);
        return <PriceDisplay price={price ? { status: "PRICED", total: price.paise } : { status: "ON_REQUEST" }} framing="from" size="sm" />;
      },
    },
    { key: "reviews", title: t("reviews"), cell: (v) => <Ratings vendor={v} service={service} locale={locale} /> },
  ];
  return (
    <div>
      <table className="w-full table-fixed border-collapse rounded-panel bg-white">
        <caption className="sr-only">{t("side")}</caption>
        <thead>
          <tr>
            {vendors.map((v, i) => (
              <th key={v.id} scope="col" className={cn(column(i), "text-left font-normal")}>
                {v.featured ? <FeaturedMark>{t("featured")}</FeaturedMark> : null}
                <span className="block font-display text-h4 text-forest">{v.name}</span>
              </th>
            ))}
          </tr>
        </thead>
        {rows.map((row) => (
          <tbody key={row.key}>
            <tr className="border-t border-line bg-ivory-deep">
              <th scope="rowgroup" colSpan={vendors.length} className="px-3 py-2 text-left text-small font-medium text-charcoal-muted sm:px-4">
                {row.title}
              </th>
            </tr>
            <tr>
              {vendors.map((v, i) => (
                <td key={v.id} className={column(i)}>
                  {row.cell(v)}
                </td>
              ))}
            </tr>
          </tbody>
        ))}
        <tfoot>
          <tr className="border-t border-line">
            {vendors.map((v, i) => (
              <td key={v.id} className={column(i)}>
                {wishes ? (
                  <WishVendor eventId={wishes.eventId} vendorId={v.id} on={wishes.vendorIds.includes(v.id)} />
                ) : (
                  <Button asChild size="sm">
                    <Link href={`/quote?category=${service}&vendor=${v.id}${state.date ? `&date=${state.date}` : ""}`} aria-label={`${t("wish")}: ${v.name}`}>
                      {t("wish")}
                    </Link>
                  </Button>
                )}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
      {vendors.length > COMPARE_NARROW ? <p className="mt-3 text-small text-charcoal-muted md:hidden">{t("wider")}</p> : null}
      <p className="mt-4 max-w-measure text-charcoal-muted">{t("wishNote")}</p>
    </div>
  );
}

const None = () => <span aria-hidden="true">–</span>;

function Photos({ vendor, service, locale, none, alt }: { vendor: PublicVendor; service: ServiceKey; locale: Locale; none: string; alt: (number: number) => string }) {
  const photos = vendor.photos.filter((p) => p.serviceKey === service);
  if (photos.length === 0) return <span className="text-charcoal-muted">{none}</span>;
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {photos.map((p, i) => (
        <li key={p.url} className="aspect-4/3 overflow-hidden rounded-crisp bg-ivory-deep" role="img" aria-label={p.caption[locale] || alt(i + 1)}>
          <UrlPicture src={p.url} className="size-full object-cover" />
        </li>
      ))}
    </ul>
  );
}

/** Only reviews of customers with a completed booking that the owner has published; an average from three (REV-04). */
async function Ratings({ vendor, service, locale }: { vendor: PublicVendor; service: ServiceKey; locale: Locale }) {
  const t = await getTranslations("compare");
  const mine = vendor.ratings.find((r) => r.serviceKey === service);
  if (!mine) return <span className="text-charcoal-muted">{t("noReviews")}</span>;
  return (
    <div className="flex flex-col gap-3">
      {mine.average ? (
        <p>
          <span className="block font-medium text-forest">{t("average", { average: mine.average.value })}</span>
          <span className="text-small text-charcoal-muted">{t("averageFrom", { count: mine.average.count })}</span>
        </p>
      ) : (
        <p className="text-small text-charcoal-muted">{t("few", { count: mine.count })}</p>
      )}
      {mine.words.map((w) => (
        <blockquote key={w.text} lang={w.locale} className="border-l-2 border-gold pl-3">
          <p className="line-clamp-6">{w.text}</p>
          {w.event[locale] ? (
            <footer lang={locale} className="mt-1 text-small text-charcoal-muted">
              {w.event[locale]}
            </footer>
          ) : null}
        </blockquote>
      ))}
    </div>
  );
}