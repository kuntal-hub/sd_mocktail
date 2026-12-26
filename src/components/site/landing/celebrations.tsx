import { getTranslations } from "next-intl/server";
import { MeniscusEdge } from "@/components/brand/alpona";
import { EventTypeIllustration } from "@/components/brand/illustrations";
import { SectionTitle, WRAP } from "@/components/site/section";
import { PictureNote, SampleNote, SitePicture } from "@/components/site/site-picture";
import { Link } from "@/lib/i18n/navigation";
import type { Locale } from "@/lib/i18n/routing";
import { cn } from "@/lib/utils";
import type { PublicEventType } from "@/modules/catalog/dto";
import type { PublicGalleryItem } from "@/modules/gallery/queries";
import { Journey } from "./journey";

/** The days we help with (LP-06): one stop for each kind of event, with a picture of our own or a labelled drawing. */
export async function Celebrations({ eventTypes, gallery, locale }: { eventTypes: PublicEventType[]; gallery: PublicGalleryItem[]; locale: Locale }) {
  if (eventTypes.length === 0) return null;
  const t = await getTranslations("site");
  return (
    <section aria-labelledby="celebrations" className="[--far-height:82rem] max-lg:far-down">
      <MeniscusEdge from="ivory" to="forest" />
      <div className="surface-forest overflow-x-clip pt-10 pb-10 [--illustration-accent:var(--color-gold)] lg:pt-14 lg:pb-14">
        <Journey rowClassName={cn(WRAP, "grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 sm:gap-x-6 lg:flex lg:max-w-none lg:snap-x lg:gap-16 lg:overflow-x-auto lg:pl-[max(2.5rem,calc((100vw-80rem)/2+2.5rem))]")}>
          <li className="col-span-full lg:flex lg:w-80 lg:shrink-0 lg:flex-col lg:justify-center">
            <SectionTitle id="celebrations" lead={t("home.celebrations.lead")}>
              {t("home.celebrations.title")}
            </SectionTitle>
          </li>
          {eventTypes.map((e) => {
            const pictures = gallery.filter((g) => g.eventType?.slug === e.slug && g.picture);
            const shown = pictures.find((g) => g.featured) ?? pictures[0];
            const text = e.illustrationKey ? t(`home.celebrations.${e.illustrationKey}`) : "";
            return (
              <li key={e.id} className="flex flex-col gap-4 lg:w-104 lg:shrink-0 lg:gap-5">
                <div className="relative aspect-4/5 overflow-hidden rounded-arch bg-emerald lg:aspect-auto lg:h-[min(26rem,52vh)]">
                  {shown?.picture ? (
                    <SitePicture
                      picture={shown.picture}
                      alt={shown.title[locale]}
                      sizes="(min-width: 1024px) 26rem, (min-width: 640px) 33vw, 50vw"
                      className="size-full"
                      imgClassName="size-full object-cover"
                    />
                  ) : e.illustrationKey ? (
                    <EventTypeIllustration kind={e.illustrationKey} className="absolute inset-0 m-auto h-3/5 w-3/5" />
                  ) : null}
                  {shown?.sample ? <SampleNote>{t("common.sample")}</SampleNote> : null}
                  {shown ? null : <PictureNote className="top-auto bottom-3">{t("common.illustration")}</PictureNote>}
                </div>
                <div>
                  <h3 className="font-display text-h4 lg:text-h3">{e.name[locale]}</h3>
                  {text ? <p className="mt-2 max-w-measure text-ivory/85 max-sm:hidden">{text}</p> : null}
                  {pictures.length > 0 ? (
                    <Link href={{ pathname: "/gallery", query: { event: e.slug } }} className="mt-2 inline-flex min-h-11 items-center underline underline-offset-4">
                      {t("home.celebrations.gallery", { name: e.name[locale] })}
                    </Link>
                  ) : null}
                </div>
              </li>
            );
          })}
        </Journey>
      </div>
      <MeniscusEdge from="forest" to="ivory" />
    </section>
  );
}
