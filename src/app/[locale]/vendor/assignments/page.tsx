import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { vendorPage } from "@/lib/auth/page-guards";
import { WorkList } from "@/modules/assignments/components/work-list";
import { listMyWork } from "@/modules/assignments/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("assignment");
  return { title: t("title") };
}

export default async function VendorAssignmentsPage() {
  const vendor = await vendorPage();
  const [{ open, past }, t, current] = await Promise.all([listMyWork(vendor), getTranslations("assignment"), getLocale()]);
  const locale = current === "bn" ? "bn" : "en";
  return (
    <>
      <PageHeader title={t("title")} description={t("lead")} />
      {open.length > 0 ? <WorkList items={open} locale={locale} /> : <EmptyState title={t("empty")} description={t("emptyBody")} />}
      {past.length > 0 ? (
        <section className="mt-12">
          <h2 className="mb-3 font-display text-h4 text-forest">{t("past")}</h2>
          <WorkList items={past} locale={locale} />
        </section>
      ) : null}
    </>
  );
}
