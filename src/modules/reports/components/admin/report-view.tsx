import type * as React from "react";
import { PeriodFilter } from "@/components/admin/period-filter";
import { ViewTabs } from "@/components/admin/view-tabs";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { toLocalDate } from "@/core/dates";
import { choosePeriod, type Period, periodQuery, type ProfitView } from "@/core/finance";
import type { BusinessContext } from "@/lib/db/scoped";
import { findReport, type ReportKey, reportPath, REPORTS } from "../../kinds";
import { buildReport } from "../../reports";
import { ReportTable } from "./report-table";

type Query = Record<string, string | string[] | undefined>;

export const viewOf = (query: { view?: unknown }): ProfitView => (query.view === "projection" ? "projection" : "actual");

/** One report with its dates, its export and its printed page. All three get the same address. */
export async function ReportView({
  owner,
  reportKey,
  query,
  children,
}: {
  owner: BusinessContext;
  reportKey: ReportKey;
  query: Query;
  /** what stands above the table, for the same days */
  children?: (period: Period, view: ProfitView) => React.ReactNode;
}) {
  const chosen = choosePeriod(query, toLocalDate());
  const moved = reportKey === "cash-flow";
  const view = moved ? "actual" : viewOf(query);
  const params = new URLSearchParams({ ...periodQuery(chosen), ...(view === "projection" ? { view } : {}) }).toString();
  const report = await buildReport(owner, reportKey, chosen.period, view);
  const path = reportPath(reportKey);
  return (
    <>
      <PageHeader
        title={findReport(reportKey)!.title}
        description={report.text}
        actions={
          <>
            <Button asChild variant="secondary">
              <a href={`/api/export/report-${reportKey}?${params}`} download>
                Export CSV
              </a>
            </Button>
            <Button asChild variant="secondary">
              <a href={`/print/report/${reportKey}?${params}`} target="_blank" rel="noreferrer">
                Print
              </a>
            </Button>
          </>
        }
      />
      <ViewTabs label="Reports" current={reportKey} tabs={REPORTS.map((r) => ({ key: r.key, label: r.title, href: `${reportPath(r.key)}?${params}` }))} />
      {/* The key starts the choices afresh when the address changes. */}
      <PeriodFilter
        key={params}
        path={path}
        preset={chosen.preset}
        period={chosen.period}
        choice={
          moved
            ? undefined
            : {
                name: "view",
                label: "Which bookings",
                all: "Finished events",
                value: view === "projection" ? view : "",
                options: [{ value: "projection", label: "Include confirmed upcoming" }],
              }
        }
      />
      {view === "projection" ? (
        <p className="mb-6 rounded-panel bg-warning-bg px-4 py-3 font-medium text-warning">Projection: confirmed bookings that are still to come are counted too. These figures can change.</p>
      ) : null}
      {report.note ? <p className="mb-6 font-medium text-warning">{report.note}</p> : null}
      {children?.(chosen.period, view)}
      <ReportTable report={report} />
    </>
  );
}
