import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { getViewer } from "@/lib/auth/viewer";
import { MenuBuilder } from "@/modules/menus/components/builder/menu-builder";
import { saveMenuAction } from "@/modules/menus/actions";
import { builderSetup } from "@/modules/menus/builder-setup";
import { listMenusToStartFrom, listPublicMenus, startingDraft } from "@/modules/menus/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("builder.menu");
  return { title: t("title"), description: t("description") };
}

/**
 * A new menu (MB-04). `?template=<slug>` starts from one of the owner's menus, `?dishes=<slug,slug>`
 * with dishes chosen elsewhere on the website (LP-04), and `&guests=<number>` with them. Nothing else is
 * read from the address.
 */
export default async function NewMenuPage({ params, searchParams }: PageProps<"/[locale]/build/menu">) {
  const { ctx, viewer, customer } = await getViewer();
  const [{ locale }, query] = await Promise.all([params, searchParams]);
  const [setup, templates, saved] = await Promise.all([
    builderSetup(ctx, null),
    listPublicMenus(ctx),
    customer ? listMenusToStartFrom(customer) : [],
  ]);
  const start = startingDraft(setup, templates, query, locale === "bn" ? "bn" : "en");
  return (
    <MenuBuilder
      setup={{ ...setup, kind: "menu", scope: "new", viewer, start, recordPath: "/build/menu" }}
      templates={templates}
      saved={saved}
      save={saveMenuAction}
    />
  );
}
