import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { customerPage } from "@/lib/auth/page-guards";
import { Link } from "@/lib/i18n/navigation";
import { PlanList } from "@/modules/events/components/plan-list";
import { listPlanDrafts } from "@/modules/events/queries";
import { AcceptInvite } from "@/modules/family/components/accept-invite";
import { EventRows } from "@/modules/family/components/event-rows";
import { listBookedEvents, listMyInvites, listSharedWithMe } from "@/modules/family/queries";
import { WaitingDrafts } from "@/modules/menus/components/waiting-drafts";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account.events");
  return { title: t("title") };
}

/** Everything the customer is planning (CUS-11): drafts, events with a booking, and events of others they help with. */
export default async function EventsPage() {
  const customer = await customerPage();
  const [t, family, plans, booked, shared, invites] = await Promise.all([
    getTranslations("account.events"),
    getTranslations("family"),
    listPlanDrafts(customer),
    listBookedEvents(customer),
    listSharedWithMe(customer),
    listMyInvites(customer),
  ]);
  const others = booked.length + shared.length + invites.length > 0;
  const add = (
    <Button asChild>
      <Link href="/build/event">{t("new")}</Link>
    </Button>
  );
  return (
    <>
      <PageHeader title={t("title")} description={t("lead")} actions={plans.length > 0 || others ? add : null} />
      <WaitingDrafts />
      {invites.length > 0 ? (
        <section className="mb-10 flex flex-col gap-3">
          <h2 className="font-display text-h3 text-forest">{family("lists.invites")}</h2>
          <ul className="divide-y divide-line border-y border-line">
            {invites.map((i) => (
              <li key={i.id} className="flex flex-col items-start gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="wrap-anywhere">{family("inviteCard.title", { name: i.host ?? "" })}</p>
                <AcceptInvite invite={{ id: i.id }} name={i.host ?? undefined} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {plans.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className={others ? "font-display text-h3 text-forest" : "sr-only"}>{family("lists.drafts")}</h2>
          <PlanList plans={plans} />
        </section>
      ) : others ? null : (
        <EmptyState title={t("emptyTitle")} description={t("emptyBody")} action={add} />
      )}
      {booked.length > 0 ? <EventRows title={family("lists.booked")} events={booked} /> : null}
      {shared.length > 0 ? <EventRows title={family("lists.shared")} events={shared} /> : null}
    </>
  );
}