import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { formatDate } from "@/core/dates";
import { averageOf } from "@/core/reviews";
import { vendorPage } from "@/lib/auth/page-guards";
import { ratingsOfVendors } from "@/modules/reviews/vendor-ratings";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("reviews.vendor");
  return { title: t("title") };
}

/** What customers said about this vendor's own services (VEN-10). No customer is named. */
export default async function VendorFeedbackPage() {
  const vendor = await vendorPage();
  const [found, t, r, services, current] = await Promise.all([
    ratingsOfVendors(vendor, [vendor.vendorId], true),
    getTranslations("reviews.vendor"),
    getTranslations("reviews"),
    getTranslations("auth.services"),
    getLocale(),
  ]);
  const locale = current === "bn" ? "bn" : "en";
  const ratings = found.get(vendor.vendorId.toHexString())!;
  const average = averageOf(ratings.map((x) => x.rating));
  return (
    <>
      <PageHeader title={t("title")} description={t("lead")} />
      {average ? (
        <>
          <p className="mb-8">
            <span className="block font-display text-h2 text-forest">{r("outOf", { rating: average.value })}</span>
            <span className="text-charcoal-muted">{t("from", { count: average.count })}</span>
          </p>
          <ul className="divide-y divide-line border-y border-line">
            {ratings.map((x, i) => (
              <li key={i} className="flex flex-col gap-1 py-4">
                <p className="font-medium text-forest">{`${services(x.serviceKey)}: ${r("outOf", { rating: x.rating })}`}</p>
                <p className="text-small text-charcoal-muted">{[x.event[locale] || x.event.en, x.eventDate ? formatDate(x.eventDate, locale, "long") : ""].filter(Boolean).join(", ")}</p>
                {x.text ? (
                  <blockquote lang={x.locale} className="mt-1 max-w-measure whitespace-pre-line wrap-anywhere">
                    {x.text}
                  </blockquote>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <EmptyState title={t("empty")} description={t("emptyBody")} />
      )}
    </>
  );
}
