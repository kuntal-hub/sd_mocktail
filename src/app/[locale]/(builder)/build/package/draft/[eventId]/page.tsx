import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { customerPage } from "@/lib/auth/page-guards";
import { PackageCustomiser } from "@/modules/events/components/package-customiser";
import { openPlanOrGo } from "@/modules/events/open-plan";
import { getPackageDraft } from "@/modules/events/queries";
import { sendContact } from "@/modules/events/start";
import { builderSetup, planChoices } from "@/modules/menus/builder-setup";
import { listOtherPackages, listPublicPackages } from "@/modules/packages/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("packages");
  return { title: t("title"), robots: { index: false, follow: false } };
}

/** The customer's own version of a package, with the rules and base price it was made with (PKG-06). */
export default async function PackageDraftPage({ params }: PageProps<"/[locale]/build/package/draft/[eventId]">) {
  const customer = await customerPage();
  const { eventId, locale } = await params;
  const { record, copy, packageName, news } = await openPlanOrGo(customer, eventId, locale, getPackageDraft);
  const [setup, choices, offered, contact, others] = await Promise.all([
    builderSetup(customer, record),
    planChoices(customer, record),
    listPublicPackages(customer),
    sendContact(customer),
    listOtherPackages(customer, copy.id),
  ]);
  return (
    <PackageCustomiser
      setup={{ ...setup, choices, kind: "package", scope: record.id, viewer: "customer", start: null, recordPath: "/build/package/draft" }}
      packageName={packageName}
      copy={copy}
      suggested={offered.find((p) => p.id === copy.id)?.suggested.map((s) => s.id) ?? []}
      news={news}
      back="/account/events"
      contact={contact}
      others={others}
    />
  );
}
