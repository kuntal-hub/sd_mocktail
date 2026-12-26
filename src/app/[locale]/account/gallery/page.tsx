import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui/page-header";
import { customerPage } from "@/lib/auth/page-guards";
import type { Locale } from "@/lib/i18n/routing";
import { GalleryFinder } from "@/modules/gallery/components/gallery-finder";
import { listPublicGallery } from "@/modules/gallery/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("site.gallery");
  return { title: t("title") };
}

/** The gallery in the panel (D-041): the same pictures as on the website, samples named as samples (HON-02). */
export default async function AccountGalleryPage({ params, searchParams }: PageProps<"/[locale]/account/gallery">) {
  const customer = await customerPage();
  const locale = (await params).locale as Locale;
  const [query, t, all] = await Promise.all([searchParams, getTranslations("site.gallery"), listPublicGallery(customer)]);
  return (
    <>
      <PageHeader title={t("title")} description={t(all.some((i) => i.sample) ? "sampleLead" : "lead")} />
      <GalleryFinder ctx={customer} query={query} locale={locale} path="/account/gallery" />
    </>
  );
}