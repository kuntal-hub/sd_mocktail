import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { customerPage } from "@/lib/auth/page-guards";
import { CateringBuilder } from "@/modules/events/components/catering-builder";
import { getCateringDraft } from "@/modules/events/queries";
import { builderSetup, planChoices } from "@/modules/menus/builder-setup";
import { listMenusToStartFrom, listPublicMenus } from "@/modules/menus/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("builder.catering");
  return { title: t("title"), robots: { index: false, follow: false } };
}

/** One of the customer's own catering drafts. Anyone else's does not exist (SEC-02). */
export default async function CateringDraftPage({ params }: PageProps<"/[locale]/build/catering/[eventId]">) {
  const customer = await customerPage();
  const record = await getCateringDraft(customer, (await params).eventId);
  if (!record) notFound();
  const [setup, choices, templates, saved] = await Promise.all([
    builderSetup(customer, record),
    planChoices(customer, record),
    listPublicMenus(customer),
    listMenusToStartFrom(customer),
  ]);
  return (
    <CateringBuilder
      setup={{ ...setup, choices, kind: "catering", scope: record.id, viewer: "customer", start: null, recordPath: "/build/catering" }}
      templates={templates}
      saved={saved}
    />
  );
}
