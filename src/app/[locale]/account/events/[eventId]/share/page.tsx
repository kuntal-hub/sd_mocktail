import { Types } from "mongoose";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui/page-header";
import { customerPage } from "@/lib/auth/page-guards";
import { ShareEvent } from "@/modules/events/components/share-event";
import { SharedEvent } from "@/modules/events/components/shared-event";
import { getSharedEvent, listPlanDrafts } from "@/modules/events/queries";
import { listShareLinks } from "@/modules/shares/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("event.share");
  return { title: t("title"), robots: { index: false, follow: false } };
}

/** Private links to one of the customer's own plans, beside what the other person will read. */
export default async function ShareEventPage({ params }: PageProps<"/[locale]/account/events/[eventId]/share">) {
  const customer = await customerPage();
  const { eventId } = await params;
  if (!(await listPlanDrafts(customer)).some((plan) => plan.id === eventId)) notFound();
  const id = new Types.ObjectId(eventId);
  const [t, links, event] = await Promise.all([getTranslations("event.share"), listShareLinks(customer, "event", id), getSharedEvent(customer, id)]);
  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <div className="grid items-start gap-10 lg:grid-cols-2">
        <ShareEvent id={eventId} links={links} />
        <section aria-labelledby="they-see" className="flex flex-col gap-4">
          <h2 id="they-see" className="font-medium">
            {t("theySee")}
          </h2>
          {event ? <SharedEvent event={event} /> : null}
        </section>
      </div>
    </>
  );
}
