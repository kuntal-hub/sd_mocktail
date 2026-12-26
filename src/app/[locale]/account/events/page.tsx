import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { customerPage } from "@/lib/auth/page-guards";
import { Link } from "@/lib/i18n/navigation";
import { PlanList } from "@/modules/events/components/plan-list";
import { listPlanDrafts } from "@/modules/events/queries";
import { WaitingDrafts } from "@/modules/menus/components/waiting-drafts";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account.events");
  return { title: t("title") };
}

/** Everything the customer is planning and has not sent yet (CUS-11). What was sent is under Bookings. */
export default async function EventsPage() {
  const customer = await customerPage();
  const [t, plans] = await Promise.all([getTranslations("account.events"), listPlanDrafts(customer)]);
  const add = (
    <Button asChild>
      <Link href="/build/event">{t("new")}</Link>
    </Button>
  );
  return (
    <>
      <PageHeader title={t("title")} description={t("lead")} actions={plans.length > 0 ? add : null} />
      <WaitingDrafts />
      {plans.length === 0 ? <EmptyState title={t("emptyTitle")} description={t("emptyBody")} action={add} /> : <PlanList plans={plans} />}
    </>
  );
}