import type { Metadata } from "next";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AreaMessages } from "@/components/area-messages";
import { AppProviders } from "@/components/providers";
import { LanguageSwitch } from "@/components/ui/language-switch";
import { Skeleton } from "@/components/ui/skeleton";
import { addDays, toLocalDate } from "@/core/dates";
import { Gallery } from "./gallery";
import { SECTION_KEYS } from "./sections";

/**
 * Component gallery (task 1C.10): every base component and state in the current language.
 * Development only: the proxy turns /<locale>/dev/* into a 404 when APP_ENV is production.
 */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("dev.gallery");
  return { title: t("metaTitle"), robots: { index: false, follow: false } };
}

/** "Today" in Kolkata decides which sample dates are in the past, so it is read per request. */
async function GalleryWithToday() {
  await connection();
  const today = toLocalDate();
  return <Gallery today={today} blocked={[addDays(today, 3), addDays(today, 4)]} />;
}

export default async function ComponentGalleryPage() {
  const t = await getTranslations("dev.gallery");
  return (
    <main id="main" className="mx-auto flex max-w-content flex-col gap-12 px-4 pt-8 pb-32 sm:px-6 md:pb-16 lg:px-8">
      <header className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <h1 className="font-display text-display text-forest">{t("title")}</h1>
          <LanguageSwitch />
        </div>
        <p className="max-w-measure text-lead text-charcoal-muted">{t("lead")}</p>
        <nav aria-label={t("jump")}>
          <ul className="flex flex-wrap gap-2">
            {SECTION_KEYS.map((key) => (
              <li key={key}>
                <a href={`#g-${key}`} className="inline-flex min-h-11 items-center rounded-pill border border-line-strong bg-white px-4 text-small text-forest hover:bg-ivory-deep">
                  {t(`sections.${key}`)}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </header>
      <Suspense fallback={<Skeleton className="h-[60vh] w-full" />}>
        <AreaMessages only={["dev"]}>
          <AppProviders>
            <GalleryWithToday />
          </AppProviders>
        </AreaMessages>
      </Suspense>
    </main>
  );
}
