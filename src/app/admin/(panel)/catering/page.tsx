import type { Metadata } from "next";
import Link from "next/link";
import { CateringTabs } from "@/components/admin/catering-tabs";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { ownerPage } from "@/lib/auth/page-guards";
import { CateringTypesForm } from "@/modules/catering/components/admin/types-form";
import { getCateringTypesForm } from "@/modules/catering/queries";

export const metadata: Metadata = { title: "Catering Management" };
export const instant = false;

export default async function CateringPage() {
  const owner = await ownerPage();
  const values = await getCateringTypesForm(owner);
  return (
    <>
      <PageHeader
        title="Catering Management"
        description="The four ways you cater, what each one covers, and your dishes."
        actions={
          <Button asChild variant="secondary">
            <Link href="/admin/catering/pricing">Plate rates</Link>
          </Button>
        }
      />
      <CateringTabs current="types" />
      <CateringTypesForm values={values} />
    </>
  );
}
