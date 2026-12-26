import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { customerPage } from "@/lib/auth/page-guards";
import { EventWizard } from "@/modules/events/components/wizard/event-wizard";
import { openPlanOrGo } from "@/modules/events/open-plan";
import { getEventDraft } from "@/modules/events/queries";
import { sendContact } from "@/modules/events/start";
import { builderSetup, planChoices } from "@/modules/menus/builder-setup";
import { listMenusToStartFrom, listPublicMenus } from "@/modules/menus/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("event");
  return { title: t("title"), robots: { index: false, follow: false } };
}

/** One of the customer's own events, at the step where it was left. Anyone else's does not exist (SEC-02). */
export default async function EventDraftPage({ params }: PageProps<"/[locale]/build/event/[eventId]">) {
  const customer = await customerPage();
  const { eventId, locale } = await params;
  const record = await openPlanOrGo(customer, eventId, locale, getEventDraft);
  const [setup, choices, templates, saved, contact] = await Promise.all([
    builderSetup(customer, record),
    planChoices(customer, record),
    listPublicMenus(customer),
    listMenusToStartFrom(customer),
    sendContact(customer),
  ]);
  return (
    <EventWizard
      setup={{ ...setup, choices, kind: "event", scope: record.id, viewer: "customer", start: null, recordPath: "/build/event" }}
      templates={templates}
      saved={saved}
      contact={contact}
    />
  );
}
