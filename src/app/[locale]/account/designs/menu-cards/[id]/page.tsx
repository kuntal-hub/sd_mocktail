import { Types } from "mongoose";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui/page-header";
import { customerPage } from "@/lib/auth/page-guards";
import { Link } from "@/lib/i18n/navigation";
import { sectionsFromMenu } from "@/core/designs";
import { MenuEditor } from "@/modules/designs/components/menu-editor";
import { getOwnDesign } from "@/modules/designs/queries";
import { designTexts, newMenu } from "@/modules/designs/texts";
import { getMenuForCard } from "@/modules/menus/queries";
import { listShareLinks } from "@/modules/shares/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("designs");
  return { title: t("menuTitle") };
}

/** "new" starts a card that exists only on the screen until it is saved; `?menu=` fills it from a saved menu. */
export default async function MenuCardPage({ params, searchParams }: PageProps<"/[locale]/account/designs/menu-cards/[id]">) {
  const [customer, { id }] = [await customerPage(), await params];
  const [t, texts, locale] = await Promise.all([getTranslations("designs"), designTexts(), getLocale()]);
  const saved = id === "new" ? null : /^[0-9a-f]{24}$/.test(id) ? await getOwnDesign(customer, customer.customerId, new Types.ObjectId(id)) : null;
  if (id !== "new" && saved?.kind !== "menu_card") notFound();
  const design = saved?.kind === "menu_card" ? saved : null;
  const { menu } = await searchParams;
  const chosen = id === "new" && typeof menu === "string" ? await getMenuForCard(customer, menu) : null;
  const content = newMenu(texts);
  const links = design ? await listShareLinks(customer, "design", new Types.ObjectId(design.id)) : [];
  return (
    <>
      <PageHeader
        breadcrumbs={
          <Link href="/account/designs" className="inline-flex min-h-11 items-center self-start text-small underline underline-offset-4">
            {t("back")}
          </Link>
        }
        title={t("menuTitle")}
        description={t("menuLead")}
      />
      <MenuEditor
        key={id}
        saved={design}
        links={links}
        initial={design ?? { template: "layers", colorSet: 0, language: locale === "bn" ? "bn" : "en", content: chosen ? { ...content, sections: sectionsFromMenu(chosen) } : content }}
        dictionary={texts.dictionary}
        samples={texts.samples}
      />
    </>
  );
}
