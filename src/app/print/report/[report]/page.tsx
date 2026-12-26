import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { formatDate, toLocalDate } from "@/core/dates";
import { choosePeriod } from "@/core/finance";
import { getActor } from "@/lib/auth/guards";
import { getBrand } from "@/modules/business/queries";
import { PrintButton } from "@/modules/quotations/components/print-button";
import { ReportPaper } from "@/modules/reports/components/admin/report-table";
import { viewOf } from "@/modules/reports/components/admin/report-view";
import { findReport } from "@/modules/reports/kinds";
import { buildReport } from "@/modules/reports/reports";
import "../../quotation/[revisionId]/quotation-print.css";

export const instant = false;

/** Browsers offer this as the name of the PDF. */
export async function generateMetadata({ params }: PageProps<"/print/report/[report]">): Promise<Metadata> {
  return { title: findReport((await params).report)?.title ?? "Report" };
}

/** A report on paper, for the owner only. Everyone else gets "not found". */
export default async function PrintReportPage({ params, searchParams }: PageProps<"/print/report/[report]">) {
  const actor = await getActor();
  const known = findReport((await params).report);
  if (actor?.role !== "owner" || !known) notFound();
  const query = await searchParams;
  const today = toLocalDate();
  const { period } = choosePeriod(query, today);
  const view = known.key === "cash-flow" ? "actual" : viewOf(query);
  const [report, brand] = await Promise.all([buildReport(actor, known.key, period, view), getBrand(actor)]);
  const day = (d: string) => formatDate(d, "en", "long");
  const days = period.from && period.to ? `${day(period.from)} to ${day(period.to)}` : period.from ? `From ${day(period.from)}` : period.to ? `Up to ${day(period.to)}` : "All time";
  return (
    <main id="main" lang="en" className="quotation-paper mx-auto w-full max-w-4xl px-4 pb-12">
      <div className="print-tools py-5">
        <PrintButton label="Print or save as PDF" />
      </div>
      <article className="quotation-sheet bg-white p-6 shadow-float sm:p-12">
        <header className="mb-6">
          <p className="text-small text-charcoal-muted">{brand.name.en}</p>
          <h1 className="font-display text-h3 text-forest">{report.title}</h1>
          <p>{days}</p>
          {view === "projection" ? <p className="font-medium">Projection: confirmed bookings that are still to come are counted too.</p> : null}
          {report.note ? <p className="font-medium">{report.note}</p> : null}
          <p className="text-small text-charcoal-muted">Printed on {day(today)}</p>
        </header>
        {report.rows.length > 0 ? (
          <div className="max-w-full overflow-x-auto print:overflow-visible">
            <ReportPaper report={report} />
          </div>
        ) : (
          <p>Nothing in these days.</p>
        )}
      </article>
    </main>
  );
}
