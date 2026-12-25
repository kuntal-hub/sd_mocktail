import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { customerPage } from "@/lib/auth/page-guards";
import { MenuBuilder } from "@/modules/menus/components/builder/menu-builder";
import { saveMenuAction } from "@/modules/menus/actions";
import { builderSetup } from "@/modules/menus/builder-setup";
import { getSavedMenu, listMenusToStartFrom, listPublicMenus } from "@/modules/menus/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("builder.menu");
  return { title: t("title"), robots: { index: false, follow: false } };
}

/** One of the customer's own saved menus (MB-06). Anyone else's does not exist (SEC-02). */
export default async function SavedMenuPage({ params }: PageProps<"/[locale]/build/menu/[menuId]">) {
  const customer = await customerPage();
  const { menuId } = await params;
  const record = await getSavedMenu(customer, menuId);
  if (!record) notFound();
  const [setup, templates, saved] = await Promise.all([builderSetup(customer, record), listPublicMenus(customer), listMenusToStartFrom(customer)]);
  return (
    <MenuBuilder
      setup={{ ...setup, kind: "menu", scope: record.id, viewer: "customer", start: null, recordPath: "/build/menu" }}
      templates={templates}
      saved={saved.filter((m) => m.id !== record.id)}
      save={saveMenuAction}
    />
  );
}
