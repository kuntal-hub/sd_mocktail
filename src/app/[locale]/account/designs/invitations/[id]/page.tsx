import { Types } from "mongoose";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui/page-header";
import { customerPage } from "@/lib/auth/page-guards";
import { Link } from "@/lib/i18n/navigation";
import { InvitationEditor } from "@/modules/designs/components/invitation-editor";
import { getOwnDesign } from "@/modules/designs/queries";
import { designTexts, newInvitation } from "@/modules/designs/texts";
import { listCardEvents } from "@/modules/guests/card";
import { listShareLinks } from "@/modules/shares/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("designs");
  return { title: t("invitationTitle") };
}

/** "new" starts a card that exists only on the screen until it is saved. */
export default async function InvitationPage({ params, searchParams }: PageProps<"/[locale]/account/designs/invitations/[id]">) {
  const [customer, { id }, query] = [await customerPage(), await params, await searchParams];
  const [t, texts, current, events] = await Promise.all([getTranslations("designs"), designTexts(), getLocale(), listCardEvents(customer)]);
  const locale: "en" | "bn" = current === "bn" ? "bn" : "en";
  const saved = id === "new" ? null : /^[0-9a-f]{24}$/.test(id) ? await getOwnDesign(customer, customer.customerId, new Types.ObjectId(id)) : null;
  if (id !== "new" && saved?.kind !== "invitation") notFound();
  const design = saved?.kind === "invitation" ? saved : null;
  const links = design ? await listShareLinks(customer, "design", new Types.ObjectId(design.id)) : [];
  // From the guest list of an event: its day and its reply link are on the new card already.
  const event = events.find((e) => e.id === (design ? design.replyEventId : query.event));
  const start = newInvitation(texts, "wedding");
  const blank = { template: "mandap" as const, colorSet: 0, language: locale, photoId: null, content: event ? { ...start, date: event.eventDate ?? "", time: event.startTime ?? "" } : start };
  return (
    <>
      <PageHeader
        breadcrumbs={
          <Link href="/account/designs" className="inline-flex min-h-11 items-center self-start text-small underline underline-offset-4">
            {t("back")}
          </Link>
        }
        title={t("invitationTitle")}
        description={t("invitationLead")}
      />
      <InvitationEditor
        key={id}
        saved={design}
        links={links}
        initial={{ ...(design ?? blank), reply: event?.links ? { eventId: event.id, links: event.links } : null }}
        events={events.map((e) => ({ id: e.id, name: e.name || (e.eventType && (e.eventType[locale] || e.eventType.en)) || t("reply.unnamed") }))}
        dictionary={texts.dictionary}
        samples={texts.samples}
        starters={texts.starters}
      />
    </>
  );
}
