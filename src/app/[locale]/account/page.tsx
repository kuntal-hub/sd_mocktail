import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { customerPage } from "@/lib/auth/page-guards";
import { Link } from "@/lib/i18n/navigation";
import { WaitingDrafts } from "@/modules/menus/components/waiting-drafts";
import { listSavedMenus } from "@/modules/menus/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("panel.account");
  return { title: t("home") };
}

/** The customer's start screen: what can be done now. Bookings and payments join in Phases 6 to 8 (CUS-04). */
export default async function AccountHomePage() {
  const customer = await customerPage();
  const [t, menus] = await Promise.all([getTranslations("panel"), listSavedMenus(customer)]);
  return (
    <>
      <PageHeader title={t("greeting", { name: customer.name })} description={t("account.lead")} />
      <WaitingDrafts />
      <div className="grid gap-4 md:grid-cols-2">
        <Choice title={t("account.planMenu")} body={t("account.planMenuBody")}>
          <Button asChild>
            <Link href="/build/menu">{t("account.planMenu")}</Link>
          </Button>
          {menus.length > 0 ? (
            <Button asChild variant="secondary">
              <Link href="/account/menus">{t("account.myMenus")}</Link>
            </Button>
          ) : null}
        </Choice>
        <Choice title={t("account.bookCatering")} body={t("account.bookCateringBody")}>
          <Button asChild variant="secondary">
            <Link href="/build/catering">{t("account.bookCatering")}</Link>
          </Button>
        </Choice>
        <Choice title={t("account.checkProfile")} body={t("account.checkProfileBody")}>
          <Button asChild variant="secondary">
            <Link href="/account/profile">{t("account.checkProfile")}</Link>
          </Button>
        </Choice>
      </div>
    </>
  );
}

function Choice({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-panel border border-line bg-white p-6">
      <div>
        <h2 className="font-display text-h3 text-forest">{title}</h2>
        <p className="mt-1 max-w-measure text-charcoal-muted">{body}</p>
      </div>
      <div className="mt-auto flex flex-wrap gap-3">{children}</div>
    </section>
  );
}
