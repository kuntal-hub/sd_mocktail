import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/admin/back-link";
import { PageHeader } from "@/components/ui/page-header";
import { ownerPage } from "@/lib/auth/page-guards";
import { listPublicCategories } from "@/modules/catalog/queries";
import { ThemeForm } from "@/modules/themes/components/admin/theme-form";
import { getThemeForm } from "@/modules/themes/queries";

export const metadata: Metadata = { title: "Theme" };
export const instant = false;

export default async function ThemePage({ params }: PageProps<"/admin/business-profile/themes/[id]">) {
  const owner = await ownerPage();
  const { id } = await params;
  const [values, categories] = await Promise.all([getThemeForm(owner, id), listPublicCategories(owner)]);
  if (!values) notFound();
  return (
    <>
      <BackLink href="/admin/business-profile/themes">Themes</BackLink>
      <PageHeader title={values.nameEn} />
      <ThemeForm values={values} categories={categories.map((c) => ({ slug: c.slug, name: c.name.en }))} />
    </>
  );
}
