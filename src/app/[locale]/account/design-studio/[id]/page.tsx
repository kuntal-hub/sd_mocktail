import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AreaMessages } from "@/components/area-messages";
import { PageHeader } from "@/components/ui/page-header";
import { customerPage } from "@/lib/auth/page-guards";
import { Link } from "@/lib/i18n/navigation";
import { LookEditor } from "@/modules/concepts/components/look-editor";
import { getConcept, getStudioChoices } from "@/modules/concepts/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("studio");
  return { title: t("title") };
}

/** One look the customer has kept. */
export default async function ConceptPage({ params }: PageProps<"/[locale]/account/design-studio/[id]">) {
  const customer = await customerPage();
  const { id } = await params;
  const [t, look, choices] = await Promise.all([getTranslations("studio"), getConcept(customer, id), getStudioChoices(customer)]);
  if (!look) notFound();
  return (
    <>
      <Link href="/account/design-studio" prefetch={false} className="inline-flex min-h-11 items-center text-forest underline underline-offset-4">
        {t("back")}
      </Link>
      <PageHeader title={look.name} />
      <AreaMessages only={["site.gallery", "site.common"]}>
        <LookEditor key={look.id} look={look} choices={choices} />
      </AreaMessages>
    </>
  );
}
