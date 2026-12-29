import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ReviewQuote } from "@/components/site/review-quote";
import { PageTop, Section } from "@/components/site/section";
import { pageMetadata } from "@/components/site/seo";
import { PageStage } from "@/components/site/stage/page-stage";
import { EmptyState } from "@/components/ui/states";
import type { Locale } from "@/lib/i18n/routing";
import { siteContext } from "@/modules/business/site";
import { listPublicReviews } from "@/modules/reviews/queries";

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/[locale]/reviews">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations("site.reviews");
  return pageMetadata({ locale, path: "/reviews", title: t("title"), description: t("description") });
}

/** Approved words only; an average only from three customer reviews (PUB-10, REV-04). */
export default async function ReviewsPage({ params }: PageProps<"/[locale]/reviews">) {
  const locale = (await params).locale as Locale;
  const [t, reviews] = await Promise.all([getTranslations("site.reviews"), listPublicReviews(await siteContext())]);
  return (
    <>
      <PageTop title={t("title")} lead={t("lead")} stage={<PageStage cast={["flower-decoration"]} />} />
      <Section className="py-10 lg:py-16">
        {reviews.average ? (
          <p className="mb-12">
            <span className="block font-display text-h2 text-forest">{t("average", { average: reviews.average.value })}</span>
            <span className="text-charcoal-muted">{t("averageFrom", { count: reviews.average.count })}</span>
          </p>
        ) : null}
        {reviews.items.length === 0 ? (
          <EmptyState title={t("empty")} description={t("emptyBody")} />
        ) : (
          <ul className="gap-16 lg:columns-2">
            {reviews.items.map((r, i) => (
              <li key={r.id} className="mb-12 break-inside-avoid border-t border-line pt-6">
                <ReviewQuote review={r} locale={locale} large={i === 0} />
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}
