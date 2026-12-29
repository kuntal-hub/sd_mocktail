import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageTop, Section } from "@/components/site/section";
import { pageMetadata } from "@/components/site/seo";
import { PageStage } from "@/components/site/stage/page-stage";
import type { Locale } from "@/lib/i18n/routing";
import { siteContext } from "@/modules/business/site";
import { GalleryFinder } from "@/modules/gallery/components/gallery-finder";
import { listPublicGallery } from "@/modules/gallery/queries";

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/[locale]/gallery">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations("site.gallery");
  return pageMetadata({ locale, path: "/gallery", title: t("title"), description: t("description") });
}

export default async function GalleryPage({ params, searchParams }: PageProps<"/[locale]/gallery">) {
  const locale = (await params).locale as Locale;
  const [query, ctx, t] = await Promise.all([searchParams, siteContext(), getTranslations("site.gallery")]);
  const samples = (await listPublicGallery(ctx)).some((i) => i.sample);
  return (
    <>
      <PageTop title={t("title")} lead={t(samples ? "sampleLead" : "lead")} stage={<PageStage cast={["photography-videography"]} />} />
      <Section className="py-10 lg:py-14">
        <GalleryFinder ctx={ctx} query={query} locale={locale} path="/gallery" />
      </Section>
    </>
  );
}