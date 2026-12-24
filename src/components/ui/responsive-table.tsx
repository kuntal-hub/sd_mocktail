import type * as React from "react";
import { cn } from "@/lib/utils";

/**
 * ResponsiveTable (DESIGN-SYSTEM §5.8): a real <table> from 768 px up; under 768 px each row is a
 * card that repeats the column labels. Both are rendered and CSS shows one, so it works without
 * JavaScript and screen readers get the table semantics on wide screens.
 */
export interface Column<Row> {
  key: string;
  header: React.ReactNode;
  cell: (row: Row) => React.ReactNode;
  /** right-aligned, tabular digits (money, counts) */
  numeric?: boolean;
  /** shown as the card's title under 768 px */
  primary?: boolean;
  /** hidden from the mobile card (e.g. a duplicate of the title) */
  hideOnCard?: boolean;
  className?: string;
}

export interface ResponsiveTableProps<Row> {
  columns: Column<Row>[];
  rows: Row[];
  rowKey: (row: Row) => string;
  caption: React.ReactNode;
  /** visually hide the caption (it still names the table for screen readers) */
  hideCaption?: boolean;
  empty?: React.ReactNode;
  className?: string;
}

export function ResponsiveTable<Row>({ columns, rows, rowKey, caption, hideCaption = true, empty, className }: ResponsiveTableProps<Row>) {
  if (rows.length === 0 && empty) return <>{empty}</>;
  const primary = columns.find((c) => c.primary) ?? columns[0];
  return (
    <div className={className}>
      <div className="hidden overflow-x-auto rounded-panel border border-line bg-white md:block">
        <table className="w-full border-collapse text-left text-body">
          <caption className={cn("px-4 py-3 text-left text-small text-charcoal-muted", hideCaption && "sr-only")}>{caption}</caption>
          <thead>
            <tr className="border-b border-line bg-ivory-deep/60">
              {columns.map((c) => (
                <th key={c.key} scope="col" className={cn("px-4 py-3 text-small font-medium text-charcoal-muted", c.numeric && "text-right", c.className)}>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={rowKey(row)} className="border-b border-line last:border-b-0 hover:bg-ivory/60">
                {columns.map((c) => (
                  <td key={c.key} className={cn("px-4 py-3 align-middle", c.numeric && "text-right tabular-nums", c.className)}>
                    {c.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="flex flex-col gap-3 md:hidden" aria-label={typeof caption === "string" ? caption : undefined}>
        {rows.map((row) => (
          <li key={rowKey(row)} className="rounded-panel border border-line bg-white p-4">
            {primary ? <div className="mb-3 font-medium text-forest">{primary.cell(row)}</div> : null}
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-small">
              {columns
                .filter((c) => c !== primary && !c.hideOnCard)
                .map((c) => (
                  <div key={c.key} className="contents">
                    <dt className="text-charcoal-muted">{c.header}</dt>
                    <dd className={cn("text-right text-charcoal", c.numeric && "tabular-nums")}>{c.cell(row)}</dd>
                  </div>
                ))}
            </dl>
          </li>
        ))}
      </ul>
    </div>
  );
}
