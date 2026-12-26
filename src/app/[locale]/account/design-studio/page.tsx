import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AreaMessages } from "@/components/area-messages";
import { PanelSection } from "@/components/panel/section";
import { PageHeader } from "@/components/ui/page-header";
import { customerPage } from "@/lib/auth/page-guards";
import { ConceptList } from "@/modules/concepts/components/concept-list";
import { Studio } from "@/modules/concepts/components/studio";
import { canAssist, getStudioChoices, listConcepts } from "@/modules/concepts/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("studio");
  return { title: t("title"), description: t("description") };
}

/** The design studio (§14.1): `?theme=` starts with a theme from the website. */
export default async function DesignStudioPage({ searchParams }: PageProps<"/[locale]/account/design-studio">) {
  const customer = await customerPage();
  const asked = (await searchParams).theme;
  const [t, choices, assisted, looks] = await Promise.all([getTranslations("studio"), getStudioChoices(customer), canAssist(customer), listConcepts(customer)]);
  return (
    <>
      <PageHeader title={t("title")} description={t("lead")} />
      <AreaMessages only={["site.gallery", "site.common"]}>
        <Studio choices={choices} assisted={assisted} themeId={choices.themes.find((x) => x.slug === asked)?.id ?? ""} />
      </AreaMessages>
      {looks.length > 0 ? (
        <PanelSection title={t("savedList")}>
          <ConceptList items={looks} />
        </PanelSection>
      ) : null}
    </>
  );
}
