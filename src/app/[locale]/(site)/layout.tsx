import { MessageCircleIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { BengaliPrompt } from "@/components/site/bengali-prompt";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { SmoothScroll } from "@/components/site/smooth-scroll";
import type { Locale } from "@/lib/i18n/routing";
import { getSiteProfile, siteContext, whatsappLink } from "@/modules/business/site";
import { getSiteNav } from "@/modules/content/site-nav";

/** Without a database during the build, the page is made on the first visit instead (siteContext). */
export const instant = false;

/** The public website: header, page, last call and footer, WhatsApp and the language question. */
export default async function SiteLayout({ children, params }: LayoutProps<"/[locale]">) {
  const locale = (await params).locale as Locale; // checked by the root layout
  const ctx = await siteContext();
  const [t, profile, nav] = await Promise.all([getTranslations({ locale, namespace: "site" }), getSiteProfile(ctx), getSiteNav(ctx)]);
  return (
    <div className="group/site flex min-h-dvh flex-col bg-ivory">
      <a
        href="#main"
        className="sr-only z-50 rounded-pill bg-ivory px-5 py-3 font-medium text-forest focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {(await getTranslations({ locale, namespace: "common" }))("actions.skipToContent")}
      </a>
      <SiteHeader profile={profile} nav={nav} locale={locale} />
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter profile={profile} nav={nav} locale={locale} />
      {profile.whatsapp ? (
        <a
          href={whatsappLink(profile.whatsapp, t("whatsapp.message"))}
          target="_blank"
          rel="noreferrer"
          className="fixed right-4 bottom-4 z-30 inline-flex min-h-14 items-center gap-2 rounded-pill border border-ivory/60 bg-forest px-4 font-medium text-ivory shadow-float hover:bg-emerald sm:px-5"
        >
          <MessageCircleIcon className="size-6" aria-hidden="true" />
          <span className="max-sm:sr-only">{t("whatsapp.label")}</span>
        </a>
      ) : null}
      {locale === "en" ? <BengaliPrompt label={t("bengaliPrompt.label")} yes={t("bengaliPrompt.yes")} no={t("bengaliPrompt.no")} /> : null}
      <SmoothScroll />
    </div>
  );
}
