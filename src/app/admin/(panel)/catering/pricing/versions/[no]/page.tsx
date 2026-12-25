import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/admin/back-link";
import { PageHeader } from "@/components/ui/page-header";
import { formatDate } from "@/core/dates";
import { ownerPage } from "@/lib/auth/page-guards";
import { VersionGrid } from "@/modules/catering/components/admin/version-grid";
import { getCateringVersion } from "@/modules/catering/queries";

export const metadata: Metadata = { title: "Older rates" };
export const instant = false;

/** An old version exactly as it was saved (RATE-08). It can be read, never changed. */
export default async function CateringVersionPage({ params }: PageProps<"/admin/catering/pricing/versions/[no]">) {
  const owner = await ownerPage();
  const { no } = await params;
  const version = /^\d{1,6}$/.test(no) ? await getCateringVersion(owner, Number(no)) : null;
  if (!version) notFound();
  return (
    <>
      <BackLink href="/admin/pricing?view=history">Older versions</BackLink>
      <PageHeader
        title={`Version ${version.versionNo}`}
        description={`Saved on ${formatDate(version.savedAt, "en")}. ${version.note || "No note."}`}
      />
      <VersionGrid rates={version.rates} />
    </>
  );
}
