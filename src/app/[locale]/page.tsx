import { getTranslations } from "next-intl/server";
import { LanguageSwitch } from "@/components/ui/language-switch";

/**
 * Temporary home page until Phase 3 builds the public website. It says plainly that the site is
 * being prepared and links nowhere that does not exist yet (no dead links).
 */
export default async function HomePage() {
  const t = await getTranslations("common");
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-6 px-6 py-16">
      <div className="flex justify-end">
        <LanguageSwitch />
      </div>
      <h1 className="text-3xl leading-snug">{t("home.title")}</h1>
      <p className="text-lg">{t("home.lead")}</p>
      <p>{t("home.note")}</p>
    </main>
  );
}
