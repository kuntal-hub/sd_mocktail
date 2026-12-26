import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { getViewer } from "@/lib/auth/viewer";
import { CateringBuilder } from "@/modules/events/components/catering-builder";
import { sendContact } from "@/modules/events/start";
import { builderSetup, planChoices } from "@/modules/menus/builder-setup";
import { listMenusToStartFrom, listPublicMenus, startingDraft } from "@/modules/menus/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("builder.catering");
  return { title: t("title"), description: t("description") };
}

/** Catering on its own, without any other service (PKG-02). Takes the same `?template=` and `?dishes=` as the menu builder. */
export default async function NewCateringPage({ params, searchParams }: PageProps<"/[locale]/build/catering">) {
  const { ctx, viewer, customer } = await getViewer();
  const [{ locale }, query] = await Promise.all([params, searchParams]);
  const [setup, choices, templates, saved, contact] = await Promise.all([
    builderSetup(ctx, null),
    planChoices(ctx, null),
    listPublicMenus(ctx),
    customer ? listMenusToStartFrom(customer) : [],
    customer && sendContact(customer),
  ]);
  const start = startingDraft(setup, templates, query, locale === "bn" ? "bn" : "en");
  return (
    <CateringBuilder
      setup={{ ...setup, choices, kind: "catering", scope: "new", viewer, start: start && { ...start, name: "" }, recordPath: "/build/catering" }}
      templates={templates}
      saved={saved}
      contact={contact}
    />
  );
}
