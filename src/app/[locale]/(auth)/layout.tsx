import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AreaMessages } from "@/components/area-messages";
import { AlponaRosette, MeniscusEdge } from "@/components/brand/alpona";
import { LanguageSwitch } from "@/components/ui/language-switch";
import { Link } from "@/lib/i18n/navigation";
import { SiteBrand, SiteBrandFallback } from "@/modules/business/components/site-brand";

/**
 * Sign-in and registration: "inside the glass" on one side, the calm ivory form on the other.
 * On phones the forest part is a short header that ends in the meniscus line.
 */
export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const t = await getTranslations("common");
  const brand = {
    surface: "dark",
    size: 44,
    fallbackName: t("brand.name"),
    nameClassName: "font-display text-caption leading-tight max-[359px]:sr-only sm:text-body sm:leading-snug lg:text-h4",
  } as const;
  return (
    <div className="grid min-h-dvh grid-rows-[auto_1fr] bg-ivory lg:grid-cols-[2fr_3fr] lg:grid-rows-1">
      <header className="surface-forest relative overflow-hidden lg:flex lg:flex-col lg:p-10">
        <div className="relative z-1 flex items-center justify-between gap-3 px-4 pt-4 pb-1 sm:px-6 lg:p-0">
          <Link href="/" className="flex min-h-11 min-w-0 items-center gap-3">
            <Suspense fallback={<SiteBrandFallback {...brand} />}>
              <SiteBrand {...brand} />
            </Suspense>
          </Link>
          <LanguageSwitch className="shrink-0" />
        </div>
        <div className="hidden flex-1 flex-col justify-end gap-6 lg:flex">
          <AlponaRosette className="absolute -top-10 -right-32 size-120 text-gold opacity-20" /* on-dark */ />
          <p className="relative max-w-sm font-display text-h2">{t("brand.tagline")}</p>
        </div>
        <MeniscusEdge from="forest" to="ivory" className="h-8 sm:h-10 lg:hidden" />
      </header>
      <main id="main" className="flex justify-center px-4 pt-4 pb-16 sm:px-6 lg:items-center lg:py-16">
        <div className="w-full max-w-md">
          <AreaMessages>{children}</AreaMessages>
        </div>
      </main>
    </div>
  );
}
