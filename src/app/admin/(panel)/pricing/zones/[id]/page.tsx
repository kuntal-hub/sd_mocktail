import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/admin/back-link";
import { PageHeader } from "@/components/ui/page-header";
import { ownerPage } from "@/lib/auth/page-guards";
import { getZoneForm } from "@/modules/pricing/admin-queries";
import { ZoneForm } from "@/modules/pricing/components/admin/zone-form";
import { EMPTY_RULE } from "@/modules/pricing/rule-fields";
import { ruleForm } from "@/modules/pricing/rule-input";
import type { ZoneForm as Values } from "@/modules/pricing/schema";

export const metadata: Metadata = { title: "Area" };
export const instant = false;

const newZone = (): Values => ({
  id: "",
  version: 0,
  nameEn: "",
  nameBn: "",
  localities: [],
  pinCodes: "",
  transport: ruleForm(EMPTY_RULE),
  showPublicly: true,
  active: true,
});

/** `id` "new" adds an area. */
export default async function ZonePage({ params }: PageProps<"/admin/pricing/zones/[id]">) {
  const owner = await ownerPage();
  const { id } = await params;
  const zone = id === "new" ? newZone() : await getZoneForm(owner, id);
  if (!zone) notFound();
  return (
    <>
      <BackLink href="/admin/pricing?view=zones">Areas and transport</BackLink>
      <PageHeader title={zone.nameEn || "Add area"} />
      <ZoneForm zone={zone} />
    </>
  );
}
