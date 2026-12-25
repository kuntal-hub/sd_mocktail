import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { customerPage } from "@/lib/auth/page-guards";
import { Link } from "@/lib/i18n/navigation";
import { DesignList } from "@/modules/designs/components/design-list";
import { designEditorPath } from "@/modules/designs/paths";
import { listDesigns } from "@/modules/designs/queries";
import { cardDictionary, designName, lookOf } from "@/modules/designs/texts";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("designs");
  return { title: t("title") };
}

export default async function DesignsPage() {
  const customer = await customerPage();
  const [designs, dictionary, t, locale] = await Promise.all([
    listDesigns(customer, customer.customerId),
    cardDictionary(),
    getTranslations("designs"),
    getLocale(),
  ]);
  const lang = locale === "bn" ? "bn" : "en";
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("lead")}
        actions={
          <>
            <Button asChild>
              <Link href={designEditorPath("invitation")}>{t("newInvitation")}</Link>
            </Button>
            <Button asChild variant="secondary">
              <Link href={designEditorPath("menu_card")}>{t("newMenu")}</Link>
            </Button>
          </>
        }
      />
      {designs.length === 0 ? (
        <EmptyState title={t("emptyTitle")} description={t("emptyBody")} />
      ) : (
        <section aria-labelledby="saved-cards" className="flex flex-col gap-6">
          <h2 id="saved-cards" className="font-display text-h3 text-forest">
            {t("list")}
          </h2>
          <DesignList
            items={designs.map((design) => ({
              id: design.id,
              name: designName(design, lang, dictionary[lang].and),
              href: designEditorPath(design.kind, design.id),
              updatedAt: design.updatedAt,
              look: lookOf(design, dictionary),
            }))}
          />
        </section>
      )}
    </>
  );
}
