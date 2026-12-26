import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/admin/back-link";
import { PageHeader } from "@/components/ui/page-header";
import { ownerPage } from "@/lib/auth/page-guards";
import { BLOCKS, isBlockKey } from "@/modules/content/blocks";
import { ContentEditor } from "@/modules/content/components/admin/content-editor";
import { getBlockForm } from "@/modules/content/queries";

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/admin/business-profile/content/[key]">): Promise<Metadata> {
  const { key } = await params;
  return { title: isBlockKey(key) ? BLOCKS[key].name : "Website texts" };
}

export default async function ContentBlockPage({ params }: PageProps<"/admin/business-profile/content/[key]">) {
  const owner = await ownerPage();
  const { key } = await params;
  if (!isBlockKey(key)) notFound();
  const { values, photos } = await getBlockForm(owner, key);
  return (
    <>
      <BackLink href="/admin/business-profile/content">Website texts</BackLink>
      <PageHeader title={BLOCKS[key].name} description={BLOCKS[key].about} />
      <ContentEditor blockKey={key} values={values} photos={photos} />
    </>
  );
}
