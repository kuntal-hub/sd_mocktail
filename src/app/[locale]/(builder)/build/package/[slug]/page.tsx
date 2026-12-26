import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getViewer } from "@/lib/auth/viewer";
import { PackageCustomiser } from "@/modules/events/components/package-customiser";
import { sendContact } from "@/modules/events/start";
import { builderSetup, planChoices } from "@/modules/menus/builder-setup";
import { draftFromBase } from "@/modules/packages/base";
import { getPackageToCustomise, listOtherPackages } from "@/modules/packages/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("packages");
  return { title: t("title"), description: t("description"), robots: { index: false } };
}

/** Making a package one's own (PKG-05). The package is only read; saving makes the customer's copy (PKG-06). */
export default async function CustomisePackagePage({ params }: PageProps<"/[locale]/build/package/[slug]">) {
  const { ctx, viewer, customer } = await getViewer();
  const { slug } = await params;
  const pkg = await getPackageToCustomise(ctx, slug);
  if (!pkg) notFound();
  const [setup, choices, contact, others] = await Promise.all([
    builderSetup(ctx, null),
    planChoices(ctx, null),
    customer && sendContact(customer),
    listOtherPackages(ctx, pkg.copy.id),
  ]);
  return (
    <PackageCustomiser
      setup={{
        ...setup,
        choices,
        kind: "package",
        scope: slug,
        viewer,
        start: null,
        fallback: draftFromBase(pkg.copy.base),
        recordPath: "/build/package/draft",
      }}
      packageName={pkg.name}
      copy={pkg.copy}
      suggested={pkg.suggested}
      news="none"
      back={`/packages/${slug}`}
      contact={contact}
      others={others}
    />
  );
}
