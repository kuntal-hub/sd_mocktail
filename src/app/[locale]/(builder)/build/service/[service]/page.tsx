import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getViewer } from "@/lib/auth/viewer";
import { siteContext } from "@/modules/business/site";
import { listPublicCategories } from "@/modules/catalog/queries";
import { ServiceBuilder } from "@/modules/events/components/service-builder";
import { sendContact, startingEvent } from "@/modules/events/start";
import { builderSetup, planChoices } from "@/modules/menus/builder-setup";

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/[locale]/build/service/[service]">): Promise<Metadata> {
  const { locale, service } = await params;
  const [t, categories] = await Promise.all([getTranslations("event.service"), siteContext().then(listPublicCategories)]);
  const name = categories.find((c) => c.slug === service)?.name[locale === "bn" ? "bn" : "en"];
  return name ? { title: t("title", { name }), description: t("description") } : {};
}

/** One kind of service on its own (BME-07). `?theme=` is taken over from a theme's page. */
export default async function NewServicePage({ params, searchParams }: PageProps<"/[locale]/build/service/[service]">) {
  const { ctx, viewer, customer } = await getViewer();
  const [{ locale, service }, query] = await Promise.all([params, searchParams]);
  const [setup, choices, contact] = await Promise.all([builderSetup(ctx, null), planChoices(ctx, null), customer && sendContact(customer)]);
  const category = choices.categories.find((c) => c.slug === service);
  if (!category) notFound();
  if (category.key === "catering") redirect(`/${locale === "bn" ? "bn" : "en"}/build/catering`);
  const fallback = { ...setup.fallback, catering: "none" as const, categoryIds: [category.id] };
  const asked = await startingEvent(ctx, fallback, choices, { theme: query.theme, event: query.event });
  const start = asked && { ...asked, categoryIds: [category.id] };
  return (
    <ServiceBuilder
      setup={{ ...setup, choices, kind: "service", scope: category.slug, viewer, fallback, start, recordPath: "/build/service/draft" }}
      contact={contact}
    />
  );
}
