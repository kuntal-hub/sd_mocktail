import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { customerPage } from "@/lib/auth/page-guards";
import { ServiceBuilder } from "@/modules/events/components/service-builder";
import { openPlanOrGo } from "@/modules/events/open-plan";
import { getServiceDraft } from "@/modules/events/queries";
import { sendContact } from "@/modules/events/start";
import { builderSetup, planChoices } from "@/modules/menus/builder-setup";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("event.service");
  return { title: t("name"), robots: { index: false, follow: false } };
}

/** One of the customer's own plans for a single service. Anyone else's does not exist (SEC-02). */
export default async function ServiceDraftPage({ params }: PageProps<"/[locale]/build/service/draft/[eventId]">) {
  const customer = await customerPage();
  const { eventId, locale } = await params;
  const record = await openPlanOrGo(customer, eventId, locale, getServiceDraft);
  const [setup, choices, contact] = await Promise.all([builderSetup(customer, record), planChoices(customer, record), sendContact(customer)]);
  return (
    <ServiceBuilder
      setup={{ ...setup, choices, kind: "service", scope: record.id, viewer: "customer", start: null, recordPath: "/build/service/draft" }}
      contact={contact}
    />
  );
}
