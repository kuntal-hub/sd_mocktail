"use client";

import { useLocale, useTranslations } from "next-intl";
import { Checkbox } from "@/components/ui/checkbox";
import type { PlanDraft } from "@/modules/menus/draft";
import type { PlanChoices } from "@/modules/menus/builder-setup";
import { useBuilder } from "@/modules/menus/components/builder/builder-context";
import { Button } from "@/components/ui/button";
import { firstQuantity, needsQuantity, PlanCard, Quantity, RulePrice, useServiceName, VariantSelect } from "@/modules/menus/components/builder/plan-parts";

type Choice = PlanChoices["services"][number];

/** Adds or removes one service; its category joins the plan with it. */
export function toggleService(draft: PlanDraft, service: Choice, on: boolean, qty: number | null): Partial<PlanDraft> {
  const others = draft.services.filter((s) => s.serviceId !== service.id);
  if (!on) return { services: others, optionalIds: draft.optionalIds.filter((id) => id !== service.id) };
  return {
    services: [...others, { serviceId: service.id, ruleId: "", qty }],
    categoryIds: draft.categoryIds.includes(service.categoryId) ? draft.categoryIds : [...draft.categoryIds, service.categoryId],
  };
}

/** Services that were chosen and are no longer offered: the plan cannot be sent with them (SRV-07). */
export function GoneServices() {
  const t = useTranslations("builder.services");
  const { draft, edit, config } = useBuilder();
  const nameOf = useServiceName();
  const gone = draft.services.filter((s) => !config.services[s.serviceId]);
  if (gone.length === 0) return null;
  return (
    <ul className="flex flex-col gap-3 rounded-panel border border-warning bg-warning-bg p-4">
      {gone.map(({ serviceId }) => (
        <li key={serviceId} className="flex flex-wrap items-center justify-between gap-3">
          <span className="min-w-0">
            <span className="block font-medium">{nameOf(serviceId)}</span>
            <span className="text-small">{t("unavailable")}</span>
          </span>
          <Button
            size="sm"
            variant="secondary"
            onClick={() =>
              edit(
                (d) => ({ services: d.services.filter((s) => s.serviceId !== serviceId), optionalIds: d.optionalIds.filter((id) => id !== serviceId) }),
                { kind: "service", serviceId },
              )
            }
          >
            {t("remove", { name: nameOf(serviceId) })}
          </Button>
        </li>
      ))}
    </ul>
  );
}

/** Everything the owner offers in one category, each with its price and a box to tick. */
export function ServiceChecklist({ categoryId, services }: { categoryId: string; services: Choice[] }) {
  const t = useTranslations("event.services");
  const locale = useLocale() as "en" | "bn";
  const { draft, edit, config, setup } = useBuilder();
  const category = setup.choices!.categories.find((c) => c.id === categoryId)!;
  return (
    <PlanCard id={`category-${category.slug}`} title={category.name[locale]} help={services.length > 0 ? category.summary[locale] || undefined : undefined}>
      {services.length === 0 ? (
        <p className="max-w-measure">{t("nothingToChoose")}</p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {services.map((service) => {
            const name = service.name[locale];
            const rules = config.services[service.id]?.rules ?? [];
            const chosen = draft.services.find((s) => s.serviceId === service.id);
            const rule = rules.find((r) => (chosen?.ruleId ? r.id === chosen.ruleId : r.isDefault)) ?? rules[0];
            const change = (part: Partial<PlanDraft["services"][number]>) =>
              edit((d) => ({ services: d.services.map((s) => (s.serviceId === service.id ? { ...s, ...part } : s)) }));
            const id = `service-${service.id}`;
            return (
              <li key={service.id} className="py-2.5">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <Checkbox
                    id={id}
                    checked={Boolean(chosen)}
                    onCheckedChange={(on) => edit((d) => toggleService(d, service, on === true, firstQuantity(rule)))}
                  />
                  <label htmlFor={id} className="flex min-h-11 min-w-0 flex-1 flex-col justify-center">
                    <span className="font-medium">{name}</span>
                    <RulePrice rule={rule} />
                  </label>
                  {chosen && needsQuantity(rule) ? <Quantity name={name} value={chosen.qty} onValueChange={(qty) => change({ qty })} /> : null}
                </div>
                {chosen && rules.length > 1 ? (
                  <div className="mt-2 ml-8 max-w-sm">
                    <VariantSelect name={name} rules={rules} value={rule?.id ?? ""} locked={false} onValueChange={change} />
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </PlanCard>
  );
}
