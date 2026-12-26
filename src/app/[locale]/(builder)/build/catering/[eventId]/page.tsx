import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { customerPage } from "@/lib/auth/page-guards";
import { CateringBuilder } from "@/modules/events/components/catering-builder";
import { openPlanOrGo } from "@/modules/events/open-plan";
import { getCateringDraft } from "@/modules/events/queries";
import { sendContact } from "@/modules/events/start";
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
  const { eventId, locale } = await params;
  const record = await openPlanOrGo(customer, eventId, locale, getCateringDraft);
  const [setup, choices, templates, saved, contact] = await Promise.all([
    builderSetup(customer, record),
    planChoices(customer, record),
    listPublicMenus(customer),
    listMenusToStartFrom(customer),
    sendContact(customer),
  ]);
  return (
    <CateringBuilder
      setup={{ ...setup, choices, kind: "catering", scope: record.id, viewer: "customer", start: null, recordPath: "/build/catering" }}
      templates={templates}
      saved={saved}
      contact={contact}
    />
  );
}
