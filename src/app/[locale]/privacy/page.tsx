import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LanguageSwitch } from "@/components/ui/language-switch";
import { PRIVACY_POLICY_VERSION } from "@/config/legal";
import { formatDate } from "@/core/dates";
import { Link } from "@/lib/i18n/navigation";
import { isLocale } from "@/lib/i18n/routing";

const SECTIONS = ["collect", "use", "who", "cookies", "safety", "choices"] as const;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("legal.privacy");
  return { title: t("title"), description: t("lead") };
}

/**
 * The privacy policy people accept when they register (SEC-12). It describes what the site really
 * does and is marked as a draft until the owner reviews it; Phase 3 moves it into editable content
 * and the public page layout (PUB-13).
 */
export default async function PrivacyPage({ params }: PageProps<"/[locale]/privacy">) {
  const { locale } = await params;
  const lang = isLocale(locale) ? locale : "en";
  const t = await getTranslations("legal");
  const common = await getTranslations("common");
  return (
    <main id="main" className="mx-auto flex max-w-measure flex-col gap-8 px-4 py-6 sm:px-6 sm:py-10">
      <div className="flex items-center justify-between gap-4">
        <Link href="/" className="inline-flex min-h-11 items-center font-display text-body text-forest">
          {common("brand.name")}
        </Link>
        <LanguageSwitch className="shrink-0" />
      </div>
      <header className="flex flex-col gap-3">
        <h1 className="font-display text-display text-forest">{t("privacy.title")}</h1>
        <p className="text-lead">{t("privacy.lead")}</p>
        <p className="rounded-crisp bg-warning-bg px-3 py-2 text-warning">{t("draft")}</p>
      </header>
      {SECTIONS.map((key) => (
        <section key={key} aria-labelledby={key} className="flex flex-col gap-2">
          <h2 id={key} className="font-display text-h3 text-forest">
            {t(`privacy.${key}.title`)}
          </h2>
          <p>{t(`privacy.${key}.body`)}</p>
        </section>
      ))}
      <p className="text-small text-charcoal-muted">
        {t("version", { date: formatDate(PRIVACY_POLICY_VERSION, lang, "long") })}
      </p>
    </main>
  );
}
