"use client";

import { useLocale, useTranslations } from "next-intl";
import type * as React from "react";
import { Button } from "@/components/ui/button";
import { eventWindow, formatDate, formatTime } from "@/core/dates";
import { formatINR } from "@/core/money";
import { hasFood } from "@/modules/menus/draft";
import { useBuilder } from "@/modules/menus/components/builder/builder-context";
import { useServiceName } from "@/modules/menus/components/builder/plan-parts";
import { MenuText } from "@/modules/menus/components/menu-text";
import { partOf, type StepKey, visibleSteps } from "../../wizard";
import { useUndecided } from "../budget-meter";

/** Everything the request will say, in one place, with the way back to each part (BME-02, step 9). */
export function PlanOverview({ go }: { go: (step: StepKey) => void }) {
  const t = useTranslations("event");
  const basics = useTranslations("builder");
  const names = useTranslations("pricing");
  const locale = useLocale() as "en" | "bn";
  const { draft, setup, dishInfo, config } = useBuilder();
  const { eventTypes, zones, themes, categories, services } = setup.choices!;
  const nameOf = useServiceName();
  const open = useUndecided();
  const word = (list: { id: string; name: { en: string; bn: string } }[], id: string) => list.find((x) => x.id === id)?.name[locale];
  const steps = visibleSteps(draft, categories);
  const { startTime, endTime, budget } = draft;
  const next = startTime && endTime && eventWindow({ eventDate: draft.eventDate || setup.today, startTime, endTime }).overnight;
  const times = startTime && endTime ? `${formatTime(startTime, locale)} – ${formatTime(endTime, locale)}${next ? ` (${t("details.overnight")})` : ""}` : null;
  const facts: [string, string | null | undefined][] = [
    [basics("basics.eventType"), word(eventTypes, draft.eventTypeId)],
    [basics("basics.eventDate"), draft.eventDate ? formatDate(draft.eventDate, locale, "long") : t("overview.noDate")],
    [t("overview.times"), times],
    [basics("basics.guests"), draft.guests > 0 ? String(draft.guests) : null],
    [t("details.venue"), draft.venue],
    [t("details.place"), draft.place],
    [basics("basics.zone"), word(zones, draft.zoneId)],
    [t("details.setting"), draft.setting && t(`details.settings.${draft.setting}`)],
    [t("details.diet"), draft.diet && t(`details.diets.${draft.diet}`)],
  ];
  const chosen = draft.services.map((s) => {
    const rules = config.services[s.serviceId]?.rules ?? [];
    const rule = s.ruleId ? rules.find((r) => r.id === s.ruleId) : undefined;
    const category = categories.find((c) => c.id === services.find((x) => x.id === s.serviceId)?.categoryId);
    const variant = rule?.name[locale];
    return { id: s.serviceId, part: category ? partOf(category) : "extras", text: [nameOf(s.serviceId), variant, s.qty && `× ${s.qty}`].filter(Boolean).join(" ") };
  });
  const list = (part: (typeof chosen)[number]["part"][]) => chosen.filter((c) => part.includes(c.part as never));
  const listed = (items: typeof chosen) =>
    items.length > 0 ? (
      <ul className="flex list-disc flex-col gap-1 pl-5">
        {items.map((c) => (
          <li key={c.id}>{c.text}</li>
        ))}
      </ul>
    ) : null;
  const theme = word(themes, draft.themeId);
  const amount = (paise: number | null) => (paise === null ? "" : formatINR(paise));
  return (
    <>
      <Part title={t("steps.names.details")} onChange={() => go("details")}>
        <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
          {facts
            .filter(([, value]) => value)
            .map(([label, value]) => (
              <div key={label}>
                <dt className="text-small text-charcoal-muted">{label}</dt>
                <dd className="font-medium break-words">{value}</dd>
              </div>
            ))}
        </dl>
        {draft.notes ? (
          <>
            <h4 className="mt-4 text-small text-charcoal-muted">{basics("notes.title")}</h4>
            <p className="max-w-measure break-words whitespace-pre-line">{draft.notes}</p>
          </>
        ) : null}
      </Part>
      <Part title={t("steps.names.budget")} onChange={() => go("budget")}>
        <p>
          {budget.mode === "" || budget.maxPaise === null
            ? t("overview.noBudget")
            : budget.mode === "range"
              ? t("overview.range", { from: amount(budget.minPaise ?? 0), to: amount(budget.maxPaise) })
              : budget.mode === "per_person"
                ? t("overview.each", { amount: amount(budget.maxPaise) })
                : t("overview.about", { amount: amount(budget.maxPaise) })}
          {budget.mode !== "" && budget.strict ? ` ${t("overview.strict")}` : null}
        </p>
      </Part>
      {steps.includes("catering") ? (
        <Part title={t("steps.names.catering")} onChange={() => go("catering")}>
          {hasFood(draft) ? (
            <>
              <p className="mb-4 font-medium">{names(`cateringTypes.${draft.cateringType}`)}</p>
              <MenuText
                className="grid gap-6 sm:grid-cols-2"
                or={basics("preview.or")}
                sections={draft.sections
                  .filter((s) => s.slots.length > 0)
                  .map((s) => ({
                    title: s.title[locale] || s.title.en,
                    places: s.slots.map((slot) => slot.options.filter((o) => o.isDefault).map((o) => dishInfo(o.menuItemId).name[locale])),
                  }))}
              />
              {draft.components.length > 0 ? (
                <p className="mt-4">{draft.components.map((c) => names(`components.${c.key}`) + (c.qty ? ` × ${c.qty}` : "")).join(", ")}</p>
              ) : null}
            </>
          ) : (
            <p>{t("overview.menuOpen")}</p>
          )}
        </Part>
      ) : null}
      {steps.includes("decoration") ? (
        <Part title={t("steps.names.decoration")} onChange={() => go("decoration")}>
          {theme ? <p className="mb-2">{t("overview.theme", { name: theme })}</p> : null}
          {listed(list(["decoration"])) ?? (theme ? null : <p>{t("overview.open")}</p>)}
        </Part>
      ) : null}
      {steps.includes("other") ? (
        <Part title={t("steps.names.other")} onChange={() => go("other")}>
          {listed(list(["other"])) ?? <p>{t("overview.open")}</p>}
        </Part>
      ) : null}
      <Part title={t("steps.names.extras")} onChange={() => go("extras")}>
        {listed(list(["extras", "catering"])) ?? <p>{t("overview.none")}</p>}
      </Part>
      {open.length > 0 ? <p className="max-w-measure text-charcoal-muted">{t("overview.undecided", { names: open.join(", ") })}</p> : null}
    </>
  );
}

function Part({ title, onChange, children }: { title: string; onChange: () => void; children: React.ReactNode }) {
  const t = useTranslations("event.overview");
  return (
    <section className="rounded-panel border border-line bg-white p-4 sm:p-5">
      <div className="mb-3 flex items-start justify-between gap-3">
        <h3 className="font-display text-h3 text-forest">{title}</h3>
        <Button variant="secondary" size="sm" onClick={onChange} aria-label={t("changeNamed", { name: title })}>
          {t("change")}
        </Button>
      </div>
      {children}
    </section>
  );
}
