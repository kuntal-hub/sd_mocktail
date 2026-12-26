import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { StatusPill, type StatusTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { addDays, toLocalDate } from "@/core/dates";
import type { VendorStatus } from "@/core/service-types";
import { vendorPage } from "@/lib/auth/page-guards";
import { Link } from "@/lib/i18n/navigation";
import { WorkList } from "@/modules/assignments/components/work-list";
import { getWorkFigures } from "@/modules/assignments/queries";
import { getVendorFigures, listMarkedDays } from "@/modules/vendors/queries";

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

  const today = toLocalDate();
  const [work, figures, days, v] = await Promise.all([
    getWorkFigures(vendor),
    getVendorFigures(vendor, vendor.vendorId),
    listMarkedDays(vendor, vendor.vendorId, today, addDays(today, 30)),
    getTranslations("vendor.home"),
  ]);
  const off = days.filter((d) => d.state !== "available").length;
  const free = days.length - off;
  const waiting = (n: number) => (n > 0 ? v("waiting", { count: n }) : null);
  const refused = (n: number) => (n > 0 ? v("rejected", { count: n }) : null);
  const locale = (await getLocale()) === "bn" ? "bn" : "en";
  const rate = work.answered > 0 ? Math.round((work.accepted / work.answered) * 100) : null;
  const list = [
    {
      href: "/vendor/assignments",
      title: t("vendor.assignments"),
      facts: [
        v("jobsDone", { count: work.completed }),
        rate === null ? null : v("acceptance", { percent: rate }),
        work.rating ? v("rating", { rating: work.rating.value }) : null,
      ],
    },
    {
      href: "/vendor/calendar",
      title: t("vendor.calendar"),
      facts: [days.length === 0 ? v("noDays") : v("days", { free, off })],
    },
    {
      href: "/vendor/services",
      title: t("vendor.services"),
      facts: [
        v("rates", { count: figures.rates.approved }),
        waiting(figures.rates.waiting),
        refused(figures.rates.rejected),
      ],
    },
    {
      href: "/vendor/portfolio",
      title: t("vendor.portfolio"),
      facts: [
        v("photos", { count: figures.photos.approved }),
        waiting(figures.photos.waiting),
        refused(figures.photos.rejected),
      ],
    },
    { href: "/vendor/documents", title: t("vendor.documents"), facts: [v("documents", { count: figures.documents })] },
  ];

  return (
    <>
      <PageHeader title={t("greeting", { name: vendor.name })} description={work.answered > 0 ? undefined : t("vendor.lead")} />
      {work.waiting > 0 ? (
        <p className="mb-8 rounded-panel bg-warning-bg px-4 py-2">
          <Link href="/vendor/assignments" className="inline-flex min-h-11 items-center font-medium text-warning underline underline-offset-4">
            {v("answerNeeded", { count: work.waiting })}
          </Link>
        </p>
      ) : null}
      {work.coming.length > 0 ? (
        <section aria-labelledby="coming-heading" className="mb-10">
          <h2 id="coming-heading" className="mb-3 font-display text-h4 text-forest">
            {v("coming")}
          </h2>
          <WorkList items={work.coming.slice(0, 5)} locale={locale} />
        </section>
      ) : null}
      <section aria-labelledby="profile-heading" className="mb-10">
        <h2 id="profile-heading" className="mb-3 font-display text-h4 text-forest">
          {v("title")}
        </h2>
        <ul className="divide-y divide-line rounded-panel border border-line bg-white">
          {list.map(({ href, title, facts }) => (
            <li key={href}>
              <Link href={href} className="flex min-h-14 flex-wrap items-center gap-x-6 gap-y-0.5 px-4 py-3 hover:bg-ivory">
                <span className="w-full font-medium text-forest underline underline-offset-4 sm:w-48">{title}</span>
                {facts.filter(Boolean).map((fact) => (
                  <span key={fact} className="text-charcoal-muted">
                    {fact}
                  </span>
                ))}
              </Link>
            </li>
          ))}
        </ul>
      </section>
      {work.coming.length > 0 || work.waiting > 0 || work.answered > 0 ? null : (
        <EmptyState
          title={t("vendor.emptyTitle")}
          description={t("vendor.emptyBody")}
          action={
            <Button asChild variant="secondary">
              <Link href="/vendor/documents">{t("vendor.addDocuments")}</Link>
            </Button>
          }
        />
      )}
    </>
  );
}
