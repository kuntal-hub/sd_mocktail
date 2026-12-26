import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { getViewer } from "@/lib/auth/viewer";
import { EventWizard } from "@/modules/events/components/wizard/event-wizard";
import { sendContact, startingEvent } from "@/modules/events/start";
import { builderSetup, planChoices } from "@/modules/menus/builder-setup";
import { listMenusToStartFrom, listPublicMenus } from "@/modules/menus/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("event");
  return { title: t("title"), description: t("description") };
}

/** "Build My Own Event" (BME-01). Takes `?event=`, `?theme=` and `?service=` with the names from the website's addresses, and `?concept=` with a look of the customer. */
export default async function NewEventPage({ searchParams }: PageProps<"/[locale]/build/event">) {
  const { ctx, viewer, customer } = await getViewer();
  const query = await searchParams;
  const [setup, choices, templates, saved, contact] = await Promise.all([
    builderSetup(ctx, null),
    planChoices(ctx, null),
    listPublicMenus(ctx),
    customer ? listMenusToStartFrom(customer) : [],
    customer && sendContact(customer),
  ]);
  const fallback = { ...setup.fallback, catering: "none" as const };
  return (
    <EventWizard
      setup={{ ...setup, choices, kind: "event", scope: "new", viewer, fallback, start: await startingEvent(ctx, fallback, choices, query, customer), recordPath: "/build/event" }}
      templates={templates}
      saved={saved}
      contact={contact}
    />
  );
}
