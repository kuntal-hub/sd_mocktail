import Link from "next/link";
import { ResponsiveTable } from "@/components/ui/responsive-table";
import { EmptyState } from "@/components/ui/states";
import { cn } from "@/lib/utils";
import { cellText, type Report, type ReportRow } from "../../kinds";

const withTotal = (report: Report): ReportRow[] => (report.total ? [...report.rows, { id: "total", cells: report.total, strong: true }] : report.rows);

/** Any report on the screen. The numbers are finished; nothing is added up here. */
export function ReportTable({ report }: { report: Report }) {
  if (report.rows.length === 0) {
    return <EmptyState title="Nothing in these days" description="A booking counts in the month of its event, once it is completed. Choose other dates above." />;
  }
  // Two columns fit on a phone as they are; one card for every line would only make the page long.
  if (report.columns.length === 2 && !report.rows.some((r) => r.href)) {
    return (
      <div className="max-w-2xl rounded-panel border border-line bg-white px-4 py-2 sm:px-6">
        <ReportPaper report={report} />
      </div>
    );
  }
  return (
    <ResponsiveTable<ReportRow>
      caption={report.title}
      rows={withTotal(report)}
      rowKey={(r) => r.id}
      columns={report.columns.map((column, i) => ({
        key: `${i}`,
        header: column.label,
        primary: i === 0,
        numeric: column.kind === "money" || column.kind === "count",
        cell: (r) => {
          const text = cellText(column.kind, r.cells[i] ?? null);
          if (i === 0 && r.href) {
            return (
              <Link href={r.href} prefetch={false} className="inline-flex min-h-11 items-center font-medium whitespace-nowrap text-forest underline underline-offset-4">
                {text}
              </Link>
            );
          }
          return <span className={cn(r.strong && "font-semibold text-forest", column.kind !== "text" && "whitespace-nowrap")}>{text}</span>;
        },
      }))}
    />
  );
}

/** The same report on paper: one plain table that may run over several pages. */
export function ReportPaper({ report }: { report: Report }) {
  return (
    <table className="w-full border-collapse text-left text-small">
      <thead>
        <tr className="border-b-2 border-forest">
          {report.columns.map((c, i) => (
            <th key={i} scope="col" className={cn("py-2 pr-3 align-bottom font-semibold last:pr-0", (c.kind === "money" || c.kind === "count") && "text-right")}>
              {c.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {withTotal(report).map((r) => (
          <tr key={r.id} className={cn("break-inside-avoid border-b border-line", r.strong && "font-semibold")}>
            {report.columns.map((c, i) => (
              <td key={i} className={cn("py-1.5 pr-3 align-top last:pr-0", (c.kind === "money" || c.kind === "count") && "text-right tabular-nums")}>
                {cellText(c.kind, r.cells[i] ?? null)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
