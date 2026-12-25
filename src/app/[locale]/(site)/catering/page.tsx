import { CheckIcon, MinusIcon } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AreaMessages } from "@/components/area-messages";
import { ServiceIllustration } from "@/components/brand/illustrations";
import { PictureGrid } from "@/components/site/lightbox";
import { PageTop, Section, SectionTitle } from "@/components/site/section";
import { pageMetadata } from "@/components/site/seo";
import { PictureNote } from "@/components/site/site-picture";
import { Button } from "@/components/ui/button";
import { Link } from "@/lib/i18n/navigation";
import type { Locale } from "@/lib/i18n/routing";
import { siteContext } from "@/modules/business/site";
import { FromPrice } from "@/modules/catalog/components/from-price";
import { listPublicCateringTypes } from "@/modules/catering/queries";
import { forLightbox } from "@/modules/gallery/present";
import { listPublicGallery } from "@/modules/gallery/queries";

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/[locale]/catering">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations("site.catering");
  return pageMetadata({ locale, path: "/catering", title: t("title"), description: t("description") });
}

const PARTS = ["food", "serve", "setup", "clear"] as const;
const TYPES = [
  { type: "FOOD_ONLY", key: "food", does: ["food"] },
  { type: "SERVING_ONLY", key: "serving", does: ["serve"] },
  { type: "FOOD_SERVING", key: "foodServing", does: ["food", "serve"] },
  { type: "COMPLETE", key: "complete", does: ["food", "serve", "setup", "clear"] },
] as const;

/** The catering types the owner offers, side by side, with their lowest rate per plate (PUB-05, CAT-01). Sample menus join in Phase 5. */
export default async function CateringPage({ params }: PageProps<"/[locale]/catering">) {
  const locale = (await params).locale as Locale;
  const ctx = await siteContext();
  const [t, offered, gallery] = await Promise.all([getTranslations("site"), listPublicCateringTypes(ctx), listPublicGallery(ctx, { category: "catering" })]);
  const types = TYPES.flatMap((type) => {
    const offer = offered.find((o) => o.type === type.type);
    return offer ? [{ ...type, fromPerPlate: offer.fromPerPlate }] : [];
  });
  return (
    <>
      <PageTop title={t("catering.title")} lead={t("catering.lead")} />
      <Section labelledBy="types" className="py-10 lg:py-16">
        <div className="grid gap-10 lg:grid-cols-[8fr_4fr] lg:items-end lg:gap-16">
          <SectionTitle id="types">{t("catering.compare")}</SectionTitle>
          <div className="relative hidden rounded-arch bg-ivory-deep p-8 text-forest lg:block">
            <ServiceIllustration kind="catering" className="w-full" />
            <PictureNote className="top-auto bottom-3">{t("common.illustration")}</PictureNote>
          </div>
        </div>
        <ul className="mt-8 border-t border-line lg:mt-12">
          {types.map((type) => (
            <li key={type.key} className="grid gap-x-10 gap-y-4 border-b border-line py-7 lg:grid-cols-[5fr_7fr] lg:py-9">
              <div>
                <h3 className="font-display text-h3 text-forest">{t(`catering.types.${type.key}.name`)}</h3>
                <p className="mt-2 max-w-md">{t(`catering.types.${type.key}.text`)}</p>
                <p className="mt-3">
                  <FromPrice service={{ fromPrice: type.fromPerPlate, fromPriceUnit: "PER_PLATE" }} size="md" />
                </p>
              </div>
              <ul className="grid content-center gap-x-8 gap-y-2 sm:grid-cols-2">
                {PARTS.map((part) => {
                  const yes = (type.does as readonly string[]).includes(part);
                  return (
                    <li key={part} className={yes ? "flex gap-3 font-medium" : "flex gap-3 text-charcoal-muted"}>
                      {yes ? <CheckIcon className="mt-1 size-4 shrink-0 text-success" aria-hidden="true" /> : <MinusIcon className="mt-1 size-4 shrink-0" aria-hidden="true" />}
                      <span>
                        {t(`catering.does.${part}`)}
                        <span className="sr-only">: {yes ? t("catering.yes") : t("catering.no")}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
        <div className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-4">
          <Button asChild size="lg">
            <Link href={{ pathname: "/quote", query: { category: "catering" } }}>{t("services.quote")}</Link>
          </Button>
          <p className="text-charcoal-muted">{t("catering.note")}</p>
        </div>
      </Section>
      {gallery.length > 0 ? (
        <Section labelledBy="pictures" className="pt-4 lg:pt-4">
          <SectionTitle id="pictures">{t("catering.pictures")}</SectionTitle>
          <AreaMessages only={["site.gallery", "site.common"]}>
            <PictureGrid
              items={await forLightbox(gallery.slice(0, 5), locale)}
              sizes="(min-width: 1024px) 40vw, 50vw"
              className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-[3fr_2fr_2fr] lg:gap-4"
              firstClassName="aspect-4/3 max-lg:col-span-2 lg:row-span-2 lg:aspect-auto"
              itemClassName="aspect-4/3"
            />
          </AreaMessages>
        </Section>
      ) : null}
    </>
  );
}
