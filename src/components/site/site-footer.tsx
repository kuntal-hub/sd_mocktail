import { getTranslations } from "next-intl/server";
import type * as React from "react";
import { MeniscusEdge } from "@/components/brand/alpona";
import { BrandMark } from "@/components/brand/logo/brand-mark";
import { Button } from "@/components/ui/button";
import { Link } from "@/lib/i18n/navigation";
import type { Locale } from "@/lib/i18n/routing";
import { phoneText, type SiteProfile, telLink, whatsappLink } from "@/modules/business/site";
import type { SiteNavKey } from "@/modules/content/site-nav";
import { SITE_PATHS } from "@/modules/content/site-paths";

const LINK = "inline-flex min-h-11 items-center underline-offset-4 hover:underline";

/**
 * The last call (LP-11) and the footer (LP-12), on forest under the meniscus line. Pages that already
 * are a form carry `data-no-call`, and the call hides there.
 */
export async function SiteFooter({ profile, nav, locale }: { profile: SiteProfile; nav: SiteNavKey[]; locale: Locale }) {
  const t = await getTranslations("site");
  return (
    <footer className="[--far-height:62rem] max-lg:far-down">
      <MeniscusEdge from="ivory" to="forest" />
      <div className="surface-forest">
        <div className="mx-auto max-w-content px-4 pb-28 sm:px-6 lg:px-10">
          <section className="grid gap-8 border-b border-ivory/15 pt-10 pb-14 group-has-data-no-call/site:hidden lg:grid-cols-[7fr_5fr] lg:items-end lg:pt-16 lg:pb-20">
            <div>
              <h2 className="font-display text-display">{t("call.title")}</h2>
              <p className="mt-4 max-w-measure text-lead text-ivory/85">{t("call.body")}</p>
            </div>
            <div className="flex flex-wrap items-center gap-4 lg:justify-end">
              <Button asChild size="lg">
                <Link href="/quote">{t("nav.quote")}</Link>
              </Button>
              {profile.phone ? (
                <Button asChild size="lg" variant="secondary">
                  <a href={telLink(profile.phone)}>{t("call.phone", { phone: phoneText(profile.phone) })}</a>
                </Button>
              ) : null}
            </div>
          </section>
          <div className="grid grid-cols-2 gap-x-6 gap-y-10 pt-12 sm:gap-x-10 lg:grid-cols-[4fr_2fr_3fr_3fr]">
            <div className="flex flex-col gap-4 max-sm:col-span-2">
              <BrandMark logo={profile.logo} surface="dark" size={56} />
              <p className="max-w-64 font-display text-h4">{profile.name[locale]}</p>
              {profile.address[locale] ? <address className="max-w-72 whitespace-pre-line text-ivory/85 not-italic">{profile.address[locale]}</address> : null}
              {profile.mapUrl ? (
                <a href={profile.mapUrl} target="_blank" rel="noreferrer" className={`${LINK} self-start underline`}>
                  {t("footer.map")}
                </a>
              ) : null}
            </div>
            <Column title={t("footer.explore")}>
              {nav.map((key) => (
                <Link key={key} href={SITE_PATHS[key]} className={LINK}>
                  {t(`nav.${key}`)}
                </Link>
              ))}
            </Column>
            <Column title={t("footer.contact")}>
              {profile.phone ? (
                <a href={telLink(profile.phone)} className={LINK}>
                  {phoneText(profile.phone)}
                </a>
              ) : null}
              {profile.whatsapp ? (
                <a href={whatsappLink(profile.whatsapp, t("whatsapp.message"))} target="_blank" rel="noreferrer" className={LINK}>
                  {t("whatsapp.label")}
                </a>
              ) : null}
              {profile.email ? (
                <a href={`mailto:${profile.email}`} className={`${LINK} wrap-anywhere`}>
                  {profile.email}
                </a>
              ) : null}
              <Link href="/contact" className={LINK}>
                {t("contact.form")}
              </Link>
              {profile.social.map((s) => (
                <a key={s.site} href={s.url} target="_blank" rel="noreferrer" className={LINK}>
                  {t(`footer.social.${s.site}`)}
                </a>
              ))}
            </Column>
            <Column title={t("footer.policies")}>
              <Link href="/terms" className={LINK}>
                {t("footer.terms")}
              </Link>
              <Link href="/privacy" className={LINK}>
                {t("footer.privacy")}
              </Link>
              <Link href="/cancellation-refund" className={LINK}>
                {t("footer.cancellation")}
              </Link>
              <Link href="/vendor-login" className={LINK}>
                {t("nav.vendorSignIn")}
              </Link>
            </Column>
          </div>
        </div>
      </div>
    </footer>
  );
}

function Column({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h2 className="font-display text-h4 text-gold">{title /* on-dark */}</h2>
      <div className="mt-2 flex flex-col items-start">{children}</div>
    </div>
  );
}
