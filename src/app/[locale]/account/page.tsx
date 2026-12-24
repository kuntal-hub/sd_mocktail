import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { customerPage } from "@/lib/auth/page-guards";
import { Link } from "@/lib/i18n/navigation";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("panel.account");
  return { title: t("home") };
}

/** The customer's start screen. Planning, bookings and payments arrive in Phases 5 to 8 (CUS-04). */
export default async function AccountHomePage() {
  const customer = await customerPage();
  const t = await getTranslations("panel");
  return (
    <>
      <PageHeader title={t("greeting", { name: customer.name })} description={t("account.lead")} />
      <EmptyState
        title={t("account.emptyTitle")}
        description={t("account.emptyBody")}
        action={
          <Button asChild variant="secondary">
            <Link href="/account/profile">{t("account.checkProfile")}</Link>
          </Button>
        }
      />
    </>
  );
}
