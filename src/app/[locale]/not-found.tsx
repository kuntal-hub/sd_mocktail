import { getTranslations } from "next-intl/server";
import { Link } from "@/lib/i18n/navigation";

export default async function LocaleNotFound() {
  const t = await getTranslations("common");
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-4 px-6 py-16">
      <h1 className="text-2xl leading-snug">{t("notFound.title")}</h1>
      <p>{t("notFound.body")}</p>
      <p>
        <Link href="/" className="underline underline-offset-4">
          {t("actions.goHome")}
        </Link>
      </p>
    </main>
  );
}
