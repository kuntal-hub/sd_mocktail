"use client";

import { useTranslations } from "next-intl";
import * as React from "react";
import { hintText, ISSUE_TEXT } from "@/components/admin/pricing/issue-text";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PriceBreakdown } from "@/components/ui/price/price-breakdown";
import { toLocalDate } from "@/core/dates";
import { formatINR } from "@/core/money";
import { type CateringType, price, type PricingConfig } from "@/core/pricing";
import { lineLabel, toPriceView } from "@/modules/pricing/view";
import { TYPE_NAMES } from "../../names";
import { rangeName, tryMenu, withDraftRates } from "../../ranges";
import type { CateringRatesForm } from "../../schema";

const count = (text: string) => (/^\d{1,6}$/.test(text.trim()) ? Number(text) : 0);

/** What a customer would see with the rates on the screen: the real engine, not a second calculation. */
export function TestCalculator({
  type,
  draft,
  config,
}: {
  type: CateringType;
  draft: Pick<CateringRatesForm, "itemSlabs" | "guestSlabs" | "cells">;
  config: PricingConfig;
}) {
  const t = useTranslations("pricing");
  const [items, setItems] = React.useState("10");
  const [guests, setGuests] = React.useState("100");
  const trial = withDraftRates(config, draft);
  const result = trial
    ? price(trial, {
        guests: count(guests),
        today: toLocalDate(),
        catering: { type, guests: count(guests), menu: tryMenu(count(items)) },
      })
    : null;
  const summary = result?.catering;
  const range = (slab: { min: number; max: number | null } | null | undefined, unit: string) =>
    slab ? rangeName({ min: String(slab.min), max: slab.max === null ? "" : String(slab.max) }, unit) : null;
  return (
    <div className="grid gap-6 rounded-panel border border-line bg-white p-4 md:grid-cols-[14rem_1fr] md:gap-10 md:p-6">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-1 md:content-start">
        <Field label="Items on the menu">
          <Input inputMode="numeric" value={items} onChange={(e) => setItems(e.target.value)} />
        </Field>
        <Field label="Guests">
          <Input inputMode="numeric" value={guests} onChange={(e) => setGuests(e.target.value)} />
        </Field>
      </div>
      <div className="min-w-0">
        <h3 className="mb-1 font-medium">{TYPE_NAMES[type]}, as customers see it</h3>
        {!result ? (
          <p>The ranges above do not fit together yet. Correct them first.</p>
        ) : result.issues.length > 0 ? (
          <ul>
            {result.issues.map((issue) => (
              <li key={issue.code}>{ISSUE_TEXT[issue.code]}</li>
            ))}
          </ul>
        ) : (
          <>
            {summary ? (
              <p className="text-small text-charcoal-muted">
                {[
                  range(summary.itemSlab, "items"),
                  range(summary.guestSlab, "guests"),
                  summary.perPlatePaise === null ? "no rate yet" : `${formatINR(summary.perPlatePaise)} per plate`,
                ]
                  .filter(Boolean)
                  .join(", ")}
              </p>
            ) : null}
            <PriceBreakdown
              lines={result.lines.map((line) => ({ id: line.id, label: lineLabel(line, "en", (key) => t(key)), amount: line.amountPaise }))}
              total={toPriceView(result, (line) => lineLabel(line, "en", (key) => t(key)))}
            />
            {result.hints.length > 0 ? (
              <ul className="mt-3 list-disc pl-5 text-small text-charcoal-muted">
                {result.hints.map((hint) => (
                  <li key={hint.kind}>{hintText(hint)}</li>
                ))}
              </ul>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
