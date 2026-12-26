"use client";

import { LightbulbIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type * as React from "react";
import { PriceBreakdown } from "@/components/ui/price/price-breakdown";
import { PriceSummaryBar } from "@/components/ui/price/price-summary-bar";
import { intlLocale } from "@/core/dates";
import { formatINR } from "@/core/money";
import { type PriceHint, type PriceIssue, type PriceLine, slabLabel } from "@/core/pricing";
import { lineLabel, toPriceView } from "@/modules/pricing/view";
import { GUESTS_REF } from "../../draft";
import { useBuilder } from "./builder-context";
import { SaveControl } from "./save-control";

/** The live estimate (§9.5): counts, range, rate, every line and the total. The engine works it all out. */
export function PricePanel({ children, action = <SaveControl /> }: { children?: React.ReactNode; action?: React.ReactNode }) {
  const locale = useLocale() as "en" | "bn";
  const t = useTranslations("pricing");
  const { result } = useBuilder();
  const view = toPriceView(result, (line) => lineLabel(line, locale, t));
  return <PriceSummaryBar price={view} breakdown={children ? <div className="flex flex-col gap-5">{children}<Breakdown /></div> : <Breakdown />} action={action} />;
}

function Breakdown() {
  const locale = useLocale() as "en" | "bn";
  const t = useTranslations("builder.price");
  const names = useTranslations("pricing");
  const { result, counts, draft, config } = useBuilder();
  const detail = (line: PriceLine) => {
    if (line.minimumApplied) return t("minimum");
    if (line.qty === null || line.unitPaise === null) return undefined;
    return t("each", { amount: formatINR(line.unitPaise), count: line.qty });
  };
  const view = toPriceView(result, (line) => lineLabel(line, locale, names));
  const included = result.included.map((key) => names(`components.${key}`));
  const facts: [string, string][] = counts
    ? [
        [t("items"), String(counts.itemCount)],
        ...(counts.premiumCount > 0 ? [[t("premium"), String(counts.premiumCount)] as [string, string]] : []),
        ...(counts.itemSlab ? [[t("slab"), t("slabItems", { range: slabLabel(counts.itemSlab) })] as [string, string]] : []),
        ...(draft.guests > 0 && counts.guestSlab ? [["", t("slabGuests", { range: slabLabel(counts.guestSlab) })] as [string, string]] : []),
        ...(draft.guests > 0 && counts.perPlatePaise !== null ? [[t("perPlate"), formatINR(counts.perPlatePaise)] as [string, string]] : []),
      ]
    : [];
  const ready = result.issues.every((i) => i.code !== "INVALID_GUESTS" && i.code !== "EMPTY_MENU" && i.code !== "NOTHING_SELECTED");
  return (
    <div className="flex flex-col gap-4">
      {facts.length > 0 ? (
        <dl className="flex flex-col gap-1.5 rounded-crisp bg-ivory-deep px-4 py-3 text-small">
          {facts.map(([label, value]) => (
            <div key={value + label} className="flex justify-between gap-4">
              <dt className="text-charcoal-muted">{label}</dt>
              <dd className="text-right font-medium tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {ready ? (
        <>
          <PriceBreakdown
            lines={result.lines.map((line) => ({ id: line.id, label: lineLabel(line, locale, names), amount: line.amountPaise, detail: detail(line) }))}
            total={view}
          />
          {result.includedTaxPaise ? (
            <p className="text-small text-charcoal-muted">
              {t("includesTax", { label: config.tax.label[locale], amount: formatINR(result.includedTaxPaise) })}
            </p>
          ) : null}
          {included.length > 0 ? (
            <p className="text-small text-charcoal-muted">
              {t("included", { parts: new Intl.ListFormat(intlLocale(locale), { type: "conjunction" }).format(included) })}
            </p>
          ) : null}
          {result.status !== "PRICED" ? (
            <details className="text-small">
              <summary className="cursor-pointer py-1 font-medium text-forest">{t("why")}</summary>
              <p className="pt-1 text-charcoal-muted">{t("whyBody")}</p>
            </details>
          ) : null}
        </>
      ) : null}
      <Issues />
      <Hints />
    </div>
  );
}

/** How close the menu is to the next range (MB-09), and when a few more guests cost less. */
export function Hints() {
  const t = useTranslations("builder.hints");
  const { result } = useBuilder();
  const text = (hint: PriceHint) => {
    if (hint.kind === "ITEMS_LEFT") return t("itemsLeft", { count: hint.count });
    if (hint.kind === "MORE_GUESTS_CHEAPER") return t("moreGuests", { count: hint.moreGuests, amount: formatINR(hint.ratePaise) });
    return hint.nextRatePaise === null ? t("slabFullUnknown") : t("slabFull", { amount: formatINR(hint.nextRatePaise) });
  };
  if (result.hints.length === 0) return null;
  return (
    <ul className="flex flex-col gap-2" data-testid="price-hints">
      {result.hints.map((hint) => (
        <li key={hint.kind} className="flex gap-2 text-small">
          <LightbulbIcon className="mt-0.5 size-4 shrink-0 text-gold-ink" aria-hidden="true" />
          {text(hint)}
        </li>
      ))}
    </ul>
  );
}

/** What has to change before there is a price. Dishes that are gone also say so on their own row. */
function Issues() {
  const t = useTranslations("builder");
  const { result, draft } = useBuilder();
  const name = useIssueName();
  if (result.issues.length === 0) return null;
  const text = (issue: PriceIssue): string => {
    if (issue.code === "INVALID_GUESTS") return t("price.enterGuests");
    if (issue.code === "NOTHING_SELECTED" && draft.catering !== "required") return t("price.addServices");
    if (issue.code === "EMPTY_MENU" || issue.code === "NOTHING_SELECTED") return t("price.addDishes");
    return t(`issues.${issue.code}`, { name: name(issue.ref) ?? t("issues.something"), limit: issue.limit ?? 0 });
  };
  return (
    <ul className="flex flex-col gap-2 text-small font-medium text-warning" data-testid="price-issues">
      {result.issues.map((issue) => (
        <li key={`${issue.code}-${issue.ref}`}>{text(issue)}</li>
      ))}
    </ul>
  );
}

/** `ref` is a dish, service, zone, extra or catering type; line ids carry a prefix such as "service:". */
function useIssueName(): (ref: string | null) => string | null {
  const locale = useLocale() as "en" | "bn";
  const t = useTranslations("pricing");
  const builder = useTranslations("builder");
  const { config, setup } = useBuilder();
  return (ref) => {
    if (!ref) return null;
    if (ref === GUESTS_REF) return builder("basics.guests");
    const id = ref.split(":").at(-1)!;
    const gone = [...setup.gone, ...(setup.choices?.goneServices ?? [])].find((x) => x.id === id)?.name;
    const found = config.dishes[id]?.name ?? config.services[id]?.name ?? config.zones[id]?.name ?? gone;
    if (found) return found[locale];
    if (t.has(`cateringTypes.${id}` as never)) return t(`cateringTypes.${id}` as never);
    if (t.has(`components.${id}` as never)) return t(`components.${id}` as never);
    return null;
  };
}
