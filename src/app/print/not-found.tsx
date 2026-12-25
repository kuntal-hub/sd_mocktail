import Link from "next/link";
import { getTranslations } from "next-intl/server";

/** The same words for a card that is gone, someone else's, or behind a link that ended (SEC-02). */
export default async function PrintNotFound() {
  const texts = await Promise.all((["bn", "en"] as const).map(async (locale) => ({ locale, t: await getTranslations({ locale, namespace: "designs" }) })));
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-8 px-6 py-16">
      {texts.map(({ locale, t }, i) => {
        const Heading = i === 0 ? "h1" : "h2";
        return (
          <section key={locale} lang={locale} className="flex flex-col gap-2">
            <Heading className="font-display text-h3 text-forest">{t("notFound")}</Heading>
            <p>{t("notFoundBody")}</p>
            <p>
              <Link href={`/${locale}/login`} className="inline-flex min-h-11 items-center underline underline-offset-4">
                {t("signIn")}
              </Link>
            </p>
          </section>
        );
      })}
    </main>
  );
}
