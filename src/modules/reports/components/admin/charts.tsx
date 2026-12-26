import Link from "next/link";
import { ResponsiveTable } from "@/components/ui/responsive-table";
import { moneyTicks, shortRupees } from "@/core/chart";
import { monthOf } from "@/core/finance";
import { formatINR } from "@/core/money";
import { cn } from "@/lib/utils";
import { monthName } from "../../kinds";
import type { MonthPoint } from "../../reports";

const SHORT = new Intl.DateTimeFormat("en-IN", { month: "short", timeZone: "UTC" });
const shortMonth = (day: string) => SHORT.format(new Date(`${day}T00:00:00Z`)).slice(0, 3);
const monthHref = (day: string) => `/admin/profit-loss?${new URLSearchParams(monthOf(day))}`;

/**
 * Revenue by month as columns, made of plain HTML: it is there without JavaScript, and every column
 * is a link to its month that shows its exact amount on hover and on keyboard focus.
 */
export function RevenueChart({ points }: { points: MonthPoint[] }) {
  const ticks = moneyTicks(Math.max(0, ...points.map((p) => p.revenuePaise)));
  const top = ticks.at(-1)!;
  const last = points.length - 1;
  return (
    <figure>
      <div className="flex gap-2">
        <div aria-hidden="true" className="relative h-52 w-12 shrink-0 text-right text-caption text-charcoal-muted tabular-nums">
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 translate-y-1/2 leading-none" style={{ bottom: `${(t / top) * 100}%` }}>
              {shortRupees(t)}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1">
          <div aria-hidden="true" className="absolute inset-x-0 top-0 h-52">
            {ticks.map((t) => (
              <span key={t} className={cn("absolute inset-x-0 border-t", t === 0 ? "border-line-strong" : "border-line")} style={{ bottom: `${(t / top) * 100}%` }} />
            ))}
          </div>
          <ol className="relative flex">
            {points.map((p, i) => (
              <li key={p.month} className="min-w-0 flex-1">
                <Link
                  href={monthHref(p.month)}
                  prefetch={false}
                  aria-label={`${monthName(p.month)}: revenue ${formatINR(p.revenuePaise)}, net profit ${formatINR(p.netProfitPaise)}`}
                  className="group relative block rounded-crisp"
                >
                  <span className="flex h-52 items-end justify-center">
                    <span
                      className="w-3/5 max-w-6 rounded-t-crisp bg-chart-1 group-hover:bg-emerald"
                      style={{ height: `${(Math.max(0, p.revenuePaise) / top) * 100}%` }}
                    />
                  </span>
                  <span className={cn("block pt-1.5 text-center text-caption text-charcoal-muted", i % 3 !== last % 3 && "max-sm:invisible")}>{shortMonth(p.month)}</span>
                  <span
                    aria-hidden="true"
                    className={cn(
                      "pointer-events-none absolute top-2 z-10 hidden w-max flex-col rounded-crisp bg-white px-3 py-2 text-left text-small shadow-float group-hover:flex group-focus-visible:flex",
                      i <= 2 ? "left-0" : i >= last - 2 ? "right-0" : "left-1/2 -translate-x-1/2",
                    )}
                  >
                    <span className="text-charcoal-muted">{monthName(p.month)}</span>
                    <span className="font-semibold">{formatINR(p.revenuePaise)}</span>
                    <span className="text-charcoal-muted">Net profit {formatINR(p.netProfitPaise)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </div>
      </div>
      <details className="mt-4">
        <summary className="inline-flex min-h-11 cursor-pointer items-center font-medium text-forest underline underline-offset-4">Show as a table</summary>
        <ResponsiveTable
          className="mt-2"
          caption="Revenue and net profit by month"
          rows={[...points].reverse()}
          rowKey={(p) => p.month}
          columns={[
            { key: "month", header: "Month", primary: true, cell: (p) => monthName(p.month) },
            { key: "revenue", header: "Revenue", numeric: true, cell: (p) => formatINR(p.revenuePaise) },
            { key: "profit", header: "Net profit", numeric: true, cell: (p) => formatINR(p.netProfitPaise) },
          ]}
        />
      </details>
    </figure>
  );
}

/** How many bookings stand at each stage. Every row opens its list, and its number stands beside the bar. */
export function StageBars({ stages }: { stages: { label: string; count: number; href: string }[] }) {
  const most = Math.max(1, ...stages.map((s) => s.count));
  return (
    <ul className="flex flex-col">
      {stages.map((s) => (
        <li key={s.label}>
          <Link href={s.href} prefetch={false} className="grid min-h-11 grid-cols-[9.5rem_1fr] items-center gap-3 rounded-crisp py-1 hover:bg-ivory">
            <span className="text-forest underline underline-offset-4">{s.label}</span>
            <span className="flex items-center gap-2">
              {s.count > 0 ? <span aria-hidden="true" className="h-4 min-w-1 rounded-r-crisp bg-chart-1" style={{ width: `${(s.count / most) * 85}%` }} /> : null}
              <span className="font-medium">{s.count}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
