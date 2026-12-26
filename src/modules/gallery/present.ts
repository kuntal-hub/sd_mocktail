import { getTranslations } from "next-intl/server";
import type { LightboxItem } from "@/components/site/lightbox";
import type { Locale } from "@/lib/i18n/routing";
import type { PublicGalleryItem } from "./queries";

/** Gallery items in one language for the browser: nothing the visitor does not see is sent along. */
export async function forLightbox(items: PublicGalleryItem[], locale: Locale): Promise<LightboxItem[]> {
  const t = await getTranslations({ locale, namespace: "site.gallery" });
  return items.map((i) => ({
    id: i.id,
    title: i.title[locale],
    caption: i.caption[locale],
    facts: [
      i.eventType?.name[locale],
      i.theme?.name[locale],
      i.guestRange ? t(`guests.${i.guestRange}`) : undefined,
      i.budgetRange ? t(`budget.${i.budgetRange}`) : undefined,
    ].filter((f): f is string => Boolean(f)),
    picture: i.picture,
    videoUrl: i.videoUrl,
    youtubeId: i.youtubeId,
    sample: i.sample,
  }));
}
