import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { customerPage } from "@/lib/auth/page-guards";
import { BudgetPlanner } from "@/modules/events/components/budget-planner";
import { openPlanOrGo } from "@/modules/events/open-plan";
import { getEventDraft } from "@/modules/events/queries";
import { builderSetup, planChoices } from "@/modules/menus/builder-setup";
import { StoreProvider } from "@/store/provider";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("event.planner");
  return { title: t("title") };
}

/** The money side of one of the customer's own events. Anyone else's does not exist (SEC-02). */
export default async function BudgetPlannerPage({ params }: PageProps<"/[locale]/account/budget/[eventId]">) {
  const customer = await customerPage();
  const { eventId, locale } = await params;
  const record = await openPlanOrGo(customer, eventId, locale, getEventDraft);
  const [setup, choices] = await Promise.all([builderSetup(customer, record), planChoices(customer, record)]);
  return (
    <StoreProvider>
      <BudgetPlanner setup={{ ...setup, choices, kind: "event", scope: record.id, viewer: "customer", start: null, recordPath: "/account/budget" }} />
    </StoreProvider>
  );
}