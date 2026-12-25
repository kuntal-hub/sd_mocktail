"use client";

import * as React from "react";
import { RupeeInput } from "@/components/admin/fields";
import { cn } from "@/lib/utils";

export interface GridCell {
  price: string;
  cost: string;
}
export type Side = keyof GridCell;
export interface GridLine {
  key: string;
  label: React.ReactNode;
  /** the same words as plain text, for screen readers */
  name: string;
}

/**
 * The plate rates of one catering type as a table to type in, like a spreadsheet: Enter and the
 * up and down arrows change the row, left and right change the column at the end of the text, and
 * copied cells from Excel or Google Sheets can be pasted.
 */
export function RateGrid({
  caption,
  rows,
  columns,
  side,
  cell,
  onChange,
  errorAt,
  readOnly,
}: {
  caption: string;
  rows: GridLine[];
  columns: GridLine[];
  /** the selling prices or the owner's costs */
  side: Side;
  cell: (row: string, column: string) => GridCell | undefined;
  onChange?: (changes: { row: string; column: string; value: string }[]) => void;
  errorAt?: (row: string, column: string) => string | undefined;
  readOnly?: boolean;
}) {
  const table = React.useRef<HTMLTableElement>(null);
  const focus = (r: number, c: number): boolean => {
    const input = table.current?.querySelector<HTMLInputElement>(`input[data-cell="${r}-${c}"]`);
    input?.focus();
    input?.select();
    return Boolean(input);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, r: number, c: number) => {
    const { selectionStart, selectionEnd, value } = e.currentTarget;
    const all = selectionStart === 0 && selectionEnd === value.length;
    const move: Record<string, [number, number] | false> = {
      Enter: [e.shiftKey ? -1 : 1, 0],
      ArrowDown: [1, 0],
      ArrowUp: [-1, 0],
      ArrowRight: (all || selectionStart === value.length) && [0, 1],
      ArrowLeft: (all || selectionEnd === 0) && [0, -1],
    };
    const step = move[e.key];
    if (!step || e.altKey || e.ctrlKey || e.metaKey) return;
    // Enter must not save the whole table in the middle of typing.
    e.preventDefault();
    focus(r + step[0], c + step[1]);
  };

  const onPaste = (e: React.ClipboardEvent<HTMLInputElement>, r: number, c: number) => {
    const lines = e.clipboardData.getData("text").replace(/\r/g, "").replace(/\n+$/, "").split("\n").map((l) => l.split("\t"));
    if (lines.length === 1 && lines[0]!.length === 1) return; // one value: the browser's own paste
    e.preventDefault();
    onChange?.(
      lines.flatMap((line, i) =>
        line.flatMap((value, j) => {
          const [row, column] = [rows[r + i], columns[c + j]];
          return row && column ? [{ row: row.key, column: column.key, value: value.trim() }] : [];
        }),
      ),
    );
  };

  return (
    <div
      className="overflow-x-auto rounded-panel border border-line bg-white"
      // Without fields inside, the keyboard needs the table itself to scroll it sideways.
      {...(readOnly ? { tabIndex: 0, role: "region", "aria-label": caption } : {})}
    >
      <table ref={table} className="w-full border-collapse text-left">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-line bg-ivory-deep/60">
            <th scope="col" className="sticky left-0 z-1 bg-ivory-deep px-4 py-3 text-small font-medium text-charcoal-muted">
              Items
            </th>
            {columns.map((c) => (
              <th key={c.key} scope="col" className="min-w-32 px-2 py-3 text-right text-small font-medium whitespace-nowrap text-charcoal-muted">
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={row.key} className="border-b border-line last:border-b-0">
              <th scope="row" className="sticky left-0 z-1 min-w-28 bg-white px-4 py-2 text-left align-middle font-medium whitespace-nowrap">
                {row.label}
              </th>
              {columns.map((column, c) => {
                const value = cell(row.key, column.key)?.[side] ?? "";
                const error = errorAt?.(row.key, column.key);
                return (
                  <td key={column.key} className="p-2 align-top">
                    {readOnly ? (
                      <span className={cn("block px-1 py-2 text-right tabular-nums", !value && "text-charcoal-muted")}>
                        {value ? `₹${value}` : "On request"}
                      </span>
                    ) : (
                      <>
                        <RupeeInput
                          data-cell={`${r}-${c}`}
                          aria-label={`${side === "price" ? "Rate" : "Your cost"} for ${row.name}, ${column.name}`}
                          aria-invalid={error ? true : undefined}
                          title={error}
                          value={value}
                          onValueChange={(v) => onChange?.([{ row: row.key, column: column.key, value: v }])}
                          onKeyDown={(e) => onKeyDown(e, r, c)}
                          onPaste={(e) => onPaste(e, r, c)}
                        />
                        {error ? (
                          <p role="alert" className="mt-1 max-w-32 text-small font-medium text-danger">
                            {error}
                          </p>
                        ) : null}
                      </>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
