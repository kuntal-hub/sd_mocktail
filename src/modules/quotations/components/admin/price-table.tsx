"use client";

import * as React from "react";
import { hintText, ISSUE_TEXT } from "@/components/admin/pricing/issue-text";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { formatBp, formatINR } from "@/core/money";
import { cn } from "@/lib/utils";
import type { Preview } from "../../queries";
import type { QuoteInput } from "../../schema";

/**
 * Price, cost and what is left, line by line (QT-04). Owner only: this component must never be used on
 * a page for customers. All figures come from the server.
 */
export function PriceTable({
  preview,
  calculating,
  draft,
  onChange,
  error,
}: {
  preview: Preview;
  calculating: boolean;
  draft: QuoteInput;
  onChange: (part: Partial<QuoteInput>) => void;
  error: (path: string) => string | undefined;
}) {
  const [open, setOpen] = React.useState<string | null>(null);
  const { totals, margin } = preview;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-h4 text-forest">Price</h2>
        <p role="status" className="text-small text-charcoal-muted">
          {calculating ? "Calculating…" : ""}
        </p>
      </div>
      {preview.issues.length > 0 ? (
        <ul className="flex flex-col gap-1 rounded-crisp bg-warning-bg px-3 py-2 text-small text-warning">
          {preview.issues.map((i) => (
            <li key={`${i.code}-${i.ref}`}>
              {ISSUE_TEXT[i.code]}
              {i.limit !== null ? ` (${i.limit})` : ""}
            </li>
          ))}
        </ul>
      ) : null}
      {preview.lines.length > 0 ? (
        <ul className="divide-y divide-line">
          {preview.lines.map((line) => {
            const override = draft.overrides.findIndex((o) => o.lineId === line.id);
            const own = draft.overrides[override];
            const cost = draft.costs.find((c) => c.lineId === line.id);
            const isOwnerLine = line.id.startsWith("owner:");
            return (
              <li key={line.id} className="py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="wrap-anywhere">
                      {line.label} {line.own ? <Badge variant="gold">Your price</Badge> : null}
                    </p>
                    {line.qty !== null && line.unitPaise !== null ? (
                      <p className="text-small text-charcoal-muted tabular-nums">
                        {line.qty} × {formatINR(line.unitPaise)}
                      </p>
                    ) : null}
                    {line.own && own?.note ? <p className="text-small text-charcoal-muted wrap-anywhere">{own.note}</p> : null}
                  </div>
                  <p className={cn("shrink-0 font-medium tabular-nums", line.amountPaise === null && "text-warning")}>
                    {line.amountPaise === null ? "No price yet" : formatINR(line.amountPaise)}
                  </p>
                </div>
                {line.derived ? null : (
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 text-small text-charcoal-muted">
                    <p className="tabular-nums">
                      {line.costInPackage ? "Its cost is in the package’s line" : line.costPaise === null ? "Cost not known" : `Cost ${formatINR(line.costPaise)}${line.costIsOwn ? " (yours)" : ""}`}
                      {line.marginPaise !== null ? `, leaves ${formatINR(line.marginPaise)}` : ""}
                    </p>
                    <Button
                      type="button"
                      variant="quiet"
                      size="sm"
                      className="px-0"
                      aria-expanded={open === line.id}
                      onClick={() => setOpen(open === line.id ? null : line.id)}
                      aria-label={`${open === line.id ? "Close" : "Change"} ${line.label}`}
                    >
                      {open === line.id ? "Close" : "Change"}
                    </Button>
                  </div>
                )}
                {open === line.id ? (
                  <div className="mt-2 grid gap-3 rounded-crisp bg-ivory p-3 sm:grid-cols-2">
                    {isOwnerLine ? null : (
                      <>
                        <Field label="Your price" optional help="Empty: the price from your rates.">
                          <MoneyInput
                            value={own?.amountPaise ?? null}
                            onValueChange={(amountPaise) =>
                              onChange({
                                overrides:
                                  amountPaise === null
                                    ? draft.overrides.filter((o) => o.lineId !== line.id)
                                    : own
                                      ? draft.overrides.map((o) => (o.lineId === line.id ? { ...o, amountPaise } : o))
                                      : [...draft.overrides, { lineId: line.id, amountPaise, note: "" }],
                              })
                            }
                          />
                        </Field>
                        <Field label="Why" help="Only you see it." error={override >= 0 ? error(`overrides.${override}.note`) : undefined}>
                          <Input
                            value={own?.note ?? ""}
                            disabled={!own}
                            onChange={(e) => onChange({ overrides: draft.overrides.map((o) => (o.lineId === line.id ? { ...o, note: e.target.value } : o)) })}
                          />
                        </Field>
                      </>
                    )}
                    <Field label="What it costs you" optional help="Empty: the cost from your catalogue.">
                      <MoneyInput
                        value={cost?.paise ?? null}
                        onValueChange={(paise) =>
                          onChange({
                            costs: [...draft.costs.filter((c) => c.lineId !== line.id), ...(paise === null ? [] : [{ lineId: line.id, paise }])],
                          })
                        }
                      />
                    </Field>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-charcoal-muted">Choose catering, a service or a line of your own, and the price appears here.</p>
      )}
      <NotUsed draft={draft} preview={preview} onChange={onChange} />
      {totals ? (
        <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 border-t-2 border-forest pt-3 tabular-nums">
          <dt className="font-medium">{preview.missing.length > 0 ? "Total so far" : "Total"}</dt>
          <dd className="text-right text-h4 font-semibold text-forest">{formatINR(totals.totalPaise)}</dd>
          <dt className="text-charcoal-muted">Advance</dt>
          <dd className="text-right">{formatINR(preview.advancePaise)}</dd>
          <dt className="text-charcoal-muted">{preview.costsComplete ? "Your cost" : "Your cost so far"}</dt>
          <dd className="text-right">{formatINR(preview.knownCostPaise)}</dd>
          {margin ? (
            <>
              <dt className="text-charcoal-muted">{preview.costsComplete ? "What is left" : "What is left at most"}</dt>
              <dd className={cn("text-right font-medium", margin.marginPaise < 0 && "text-danger")}>
                {formatINR(margin.marginPaise)}
                {margin.marginBp !== null ? ` (${formatBp(margin.marginBp)})` : ""}
              </dd>
            </>
          ) : null}
        </dl>
      ) : null}
      {preview.hints.length > 0 ? (
        <ul className="list-disc pl-5 text-small text-charcoal-muted">
          {preview.hints.map((h) => (
            <li key={h.kind}>{hintText(h)}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** An own price for something that is no longer in the quotation would be forgotten silently; say so. */
function NotUsed({ draft, preview, onChange }: { draft: QuoteInput; preview: Preview; onChange: (part: Partial<QuoteInput>) => void }) {
  const ids = new Set(preview.lines.map((l) => l.id));
  const left = draft.overrides.filter((o) => !ids.has(o.lineId));
  if (left.length === 0) return null;
  return (
    <p className="text-small text-charcoal-muted">
      {left.length === 1 ? "One of your own prices belongs" : `${left.length} of your own prices belong`} to something you took out.{" "}
      <button type="button" className="min-h-6 text-forest underline underline-offset-4" onClick={() => onChange({ overrides: draft.overrides.filter((o) => ids.has(o.lineId)) })}>
        Forget it
      </button>
    </p>
  );
}
