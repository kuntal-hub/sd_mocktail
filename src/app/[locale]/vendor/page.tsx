import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { StatusPill, type StatusTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import type { VendorStatus } from "@/core/service-types";
import { vendorPage } from "@/lib/auth/page-guards";
import { Link } from "@/lib/i18n/navigation";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("panel.vendor");
  return { title: t("home") };
}

const TONE: Record<Exclude<VendorStatus, "approved">, StatusTone> = {
  pending: "pending",
  rejected: "danger",
  suspended: "warning",
};

/** Until the owner approves them, a vendor sees this status and nothing else (ACC-02, VEN-01). */
export default async function VendorHomePage() {
  const vendor = await vendorPage({ anyStatus: true });
  const t = await getTranslations("panel");
  const status = vendor.vendorStatus;

  if (status !== "approved") {
    return (
      <section className="mx-auto flex max-w-measure flex-col items-start gap-4 py-6">
        <StatusPill tone={TONE[status]}>{t(`vendor.status.${status}.label`)}</StatusPill>
        <h1 className="font-display text-h2 text-forest">{t(`vendor.status.${status}.title`)}</h1>
        <p className="text-lead">{t(`vendor.status.${status}.body`)}</p>
        {status !== "pending" && vendor.statusReason ? (
          <div className="w-full rounded-crisp bg-ivory-deep px-4 py-3">
            <h2 className="text-small font-medium text-charcoal-muted">{t("vendor.reason")}</h2>
            <p className="wrap-anywhere">{vendor.statusReason}</p>
          </div>
        ) : null}
      </section>
    );
  }

  return (
    <>
      <PageHeader title={t("greeting", { name: vendor.name })} description={t("vendor.lead")} />
      <EmptyState
        title={t("vendor.emptyTitle")}
        description={t("vendor.emptyBody")}
        action={
          <Button asChild variant="secondary">
            <Link href="/vendor/documents">{t("vendor.addDocuments")}</Link>
          </Button>
        }
      />
    </>
  );
}
