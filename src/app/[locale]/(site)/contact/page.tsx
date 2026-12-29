import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import type * as React from "react";
import { AreaMessages } from "@/components/area-messages";
import { MapCard } from "@/components/site/map-card";
import { PageTop, Section, SectionTitle } from "@/components/site/section";
import { pageMetadata } from "@/components/site/seo";
import { PageStage } from "@/components/site/stage/page-stage";
import type { Locale } from "@/lib/i18n/routing";
import { getSiteProfile, phoneText, siteContext, telLink, whatsappLink } from "@/modules/business/site";
import { ContactForm } from "@/modules/enquiries/components/contact-form";

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/[locale]/contact">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations("site.contact");
  return pageMetadata({ locale, path: "/contact", title: t("title"), description: t("description") });
}

const LINK = "inline-flex min-h-11 items-center text-forest underline underline-offset-4 wrap-anywhere";

/** "19:30" as "7:30 pm" / "সন্ধ্যা ৭:৩০"; the clock text follows the language. */
function clock(time: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === "bn" ? "bn-IN-u-nu-latn" : "en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "UTC" }).format(
    new Date(`2000-01-02T${time}:00Z`),
  );
}
const weekday = (day: number, locale: Locale) =>
  new Intl.DateTimeFormat(locale === "bn" ? "bn-IN" : "en-IN", { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2000, 0, 2 + day))); // 2 January 2000 was a Sunday

/** Every way to reach the business, and the message form (PUB-11). */
export default async function ContactPage({ params }: PageProps<"/[locale]/contact">) {
  const locale = (await params).locale as Locale;
  const [t, profile] = await Promise.all([getTranslations("site"), getSiteProfile(await siteContext())]);
  const address = profile.address[locale];
  const place = profile.geo ? `${profile.geo.lat},${profile.geo.lng}` : profile.address.en;
  const hours = [...profile.hours].sort((a, b) => ((a.day + 6) % 7) - ((b.day + 6) % 7));
  const known = Boolean(profile.phone || profile.whatsapp || profile.email || address);
  return (
    <div data-no-call="">
      <PageTop title={t("contact.title")} lead={t("contact.lead")} stage={<PageStage cast={["letter"]} className="max-lg:hidden" />} />
      <Section className="grid gap-14 py-10 lg:grid-cols-[7fr_5fr] lg:gap-20 lg:py-16">
        <section aria-labelledby="write">
          <SectionTitle id="write" className="mb-8">
            {t("contact.form")}
          </SectionTitle>
          <AreaMessages only={["enquiry"]}>
            <ContactForm />
          </AreaMessages>
        </section>
        <section aria-labelledby="reach">
          <SectionTitle id="reach" className="mb-6">
            {t("contact.reach")}
          </SectionTitle>
          {known ? (
            <dl className="flex flex-col gap-4">
              {profile.phone ? (
                <Row name={t("contact.phone")}>
                  <a href={telLink(profile.phone)} className={LINK}>
                    {phoneText(profile.phone)}
                  </a>
                </Row>
              ) : null}
              {profile.whatsapp ? (
                <Row name={t("contact.whatsapp")}>
                  <a href={whatsappLink(profile.whatsapp, t("whatsapp.message"))} target="_blank" rel="noreferrer" className={LINK}>
                    {phoneText(profile.whatsapp)}
                  </a>
                </Row>
              ) : null}
              {profile.email ? (
                <Row name={t("contact.email")}>
                  <a href={`mailto:${profile.email}`} className={LINK}>
                    {profile.email}
                  </a>
                </Row>
              ) : null}
              {address ? (
                <Row name={t("contact.address")}>
                  <address className="whitespace-pre-line not-italic">{address}</address>
                </Row>
              ) : null}
            </dl>
          ) : (
            <p>{t("contact.noDetails")}</p>
          )}
          {hours.length > 0 ? (
            <>
              <h3 className="mt-8 font-display text-h4 text-forest">{t("contact.hours")}</h3>
              <dl className="mt-2">
                {hours.map((h) => (
                  <div key={h.day} className="flex justify-between gap-6 border-b border-line py-2">
                    <dt>{weekday(h.day, locale)}</dt>
                    <dd className="tabular-nums">{h.closed ? t("contact.closed") : `${clock(h.open, locale)} – ${clock(h.close, locale)}`}</dd>
                  </div>
                ))}
              </dl>
            </>
          ) : null}
        </section>
        {place ? (
          <section aria-labelledby="map" className="lg:col-span-2">
            <SectionTitle id="map" className="mb-6">
              {t("contact.map")}
            </SectionTitle>
            <MapCard query={place} title={t("contact.mapTitle")} show={t("contact.mapShow")} note={t("contact.mapNote")} />
            {profile.mapUrl ? (
              <a href={profile.mapUrl} target="_blank" rel="noreferrer" className={`${LINK} mt-2`}>
                {t("contact.mapOpen")}
              </a>
            ) : null}
          </section>
        ) : null}
      </Section>
    </div>
  );
}

function Row({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-small text-charcoal-muted">{name}</dt>
      <dd>{children}</dd>
    </div>
  );
}
