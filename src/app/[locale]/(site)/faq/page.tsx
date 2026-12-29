import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageTop, Section } from "@/components/site/section";
import { JsonLd, pageMetadata } from "@/components/site/seo";
import { PageStage } from "@/components/site/stage/page-stage";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { Link } from "@/lib/i18n/navigation";
import type { Locale } from "@/lib/i18n/routing";
import { siteContext } from "@/modules/business/site";
import { getPublicBlock } from "@/modules/content/queries";

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/[locale]/faq">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations("site.faq");
  return pageMetadata({ locale, path: "/faq", title: t("title"), description: t("description") });
}

export default async function FaqPage({ params }: PageProps<"/[locale]/faq">) {
  const locale = (await params).locale as Locale;
  const [t, faq] = await Promise.all([getTranslations("site"), getPublicBlock(await siteContext(), "faq")]);
  return (
    <>
      <PageTop title={t("faq.title")} lead={t("faq.lead")} stage={<PageStage cast={["letter"]} />} />
      <Section className="py-10 lg:py-16">
        {faq.items.length === 0 ? (
          <EmptyState
            title={t("faq.empty")}
            description={t("faq.emptyBody")}
            action={
              <Button asChild variant="secondary">
                <Link href="/contact">{t("nav.contact")}</Link>
              </Button>
            }
          />
        ) : (
          <>
            <JsonLd
              data={{
                "@type": "FAQPage",
                mainEntity: faq.items.map((i) => ({ "@type": "Question", name: i.title[locale], acceptedAnswer: { "@type": "Answer", text: i.text[locale] } })),
              }}
            />
            <div className="max-w-4xl border-t border-line">
              {faq.items.map((i) => (
                <details key={i.title.en} className="group/q border-b border-line">
                  <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-6 py-4 font-display text-h4 text-forest [&::-webkit-details-marker]:hidden">
                    {i.title[locale]}
                    <span className="relative size-4 shrink-0" aria-hidden="true">
                      <span className="absolute inset-x-0 top-1/2 h-0.5 bg-gold-ink" />
                      <span className="absolute inset-y-0 left-1/2 w-0.5 bg-gold-ink transition-transform duration-(--dur-base) group-open/q:scale-y-0" />
                    </span>
                  </summary>
                  <p className="max-w-measure pb-6 whitespace-pre-line">{i.text[locale]}</p>
                </details>
              ))}
            </div>
          </>
        )}
      </Section>
    </>
  );
}
