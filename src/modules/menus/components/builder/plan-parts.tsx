"use client";

import { PlusIcon, XIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import { ChoiceSelect } from "@/components/forms/choice-select";
import { Badge } from "@/components/ui/badge";
import { Button, IconButton } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { SearchInput } from "@/components/ui/search-input";
import { Textarea } from "@/components/ui/textarea";
import type { LocalDate } from "@/core/dates";
import { COMPONENT_KEYS, type PriceRule, type PricingServiceRule, QUANTITY_RULE_TYPES, ruleFromPrice } from "@/core/pricing";
import { FromPrice } from "@/modules/catalog/components/from-price";
import { fromPriceView } from "@/modules/pricing/view";
import type { DraftService } from "../../draft";
import { CountInput } from "./basics";
import { useBuilder } from "./builder-context";

/* The parts of a plan besides the menu. Used by the catering booking and the package customiser. */

export function PlanCard({ id, title, help, children }: { id: string; title: string; help?: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="rounded-panel border border-line bg-white p-4 sm:p-5">
      <h2 id={id} className="font-display text-h3 text-forest">
        {title}
      </h2>
      {help ? <p className="mt-1 max-w-measure text-small text-charcoal-muted">{help}</p> : null}
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** Occasion, day and place. All may stay open; they only make the price more exact. */
export function EventFields({ error }: { error?: string }) {
  const t = useTranslations("builder.basics");
  const locale = useLocale() as "en" | "bn";
  const { draft, edit, setup } = useBuilder();
  const { eventTypes, zones } = setup.choices!;
  const options = (list: typeof zones) => [{ value: "", label: t("notChosen") }, ...list.map((x) => ({ value: x.id, label: x.name[locale] }))];
  return (
    <>
      <Field label={t("eventType")} error={error}>
        <ChoiceSelect value={draft.eventTypeId} onValueChange={(eventTypeId) => edit(() => ({ eventTypeId }))} options={options(eventTypes)} />
      </Field>
      <Field label={t("eventDate")}>
        <DatePicker
          value={(draft.eventDate || null) as LocalDate | null}
          min={setup.choices!.firstDay}
          placeholder={t("notChosen")}
          onValueChange={(day) => edit(() => ({ eventDate: day ?? "" }))}
        />
      </Field>
      {zones.length > 0 ? (
        <Field label={t("zone")}>
          <ChoiceSelect value={draft.zoneId} onValueChange={(zoneId) => edit(() => ({ zoneId }))} options={options(zones)} />
        </Field>
      ) : null}
    </>
  );
}

/** The look of the decoration (PKG-05): each theme by its name and its colours. It changes no price. */
export function ThemePicker() {
  const t = useTranslations("builder.theme");
  const locale = useLocale() as "en" | "bn";
  const { draft, edit, setup } = useBuilder();
  const { themes } = setup.choices!;
  if (themes.length === 0) return null;
  const tile =
    "flex min-h-14 cursor-pointer items-center gap-3 rounded-crisp border border-line-strong px-4 py-3 hover:border-forest has-data-[state=checked]:border-forest has-data-[state=checked]:bg-ivory-deep";
  return (
    <PlanCard id="plan-theme" title={t("title")} help={t("help")}>
      <RadioGroup
        aria-labelledby="plan-theme"
        value={draft.themeId || "none"}
        onValueChange={(id) => edit(() => ({ themeId: id === "none" ? "" : id }))}
        // By the width of the card, not of the window: at 768 px the price panel stands beside it.
        className="grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))]"
      >
        {themes.map((theme) => (
          <label key={theme.id} className={tile}>
            <RadioGroupItem value={theme.id} />
            <span className="min-w-0 flex-1 font-medium">{theme.name[locale]}</span>
            <span className="flex h-6 w-20 shrink-0 overflow-hidden rounded-crisp border border-line" aria-hidden="true">
              {theme.palette.map((hex) => (
                <span key={hex} className="flex-1" style={{ backgroundColor: hex }} />
              ))}
            </span>
          </label>
        ))}
        <label className={tile}>
          <RadioGroupItem value="none" />
          <span className="font-medium">{t("none")}</span>
        </label>
      </RadioGroup>
    </PlanCard>
  );
}

export const needsQuantity = (rule: PriceRule | undefined) => rule !== undefined && QUANTITY_RULE_TYPES.includes(rule.type);
export const firstQuantity = (rule: PriceRule | undefined) => (needsQuantity(rule) ? (rule!.minQty ?? 1) : null);

export function RulePrice({ rule }: { rule: PriceRule | undefined }) {
  const from = rule ? ruleFromPrice(rule) : null;
  return <FromPrice service={{ fromPrice: fromPriceView(from), fromPriceUnit: from?.unit ?? "FIXED" }} />;
}

/** Serving staff, utensils and the rest, as far as the chosen catering type sells them separately (PKG-05). */
export function ExtrasEditor() {
  const t = useTranslations("builder.extras");
  const names = useTranslations("pricing.components");
  const { draft, edit, config, locks } = useBuilder();
  const { components } = config.catering.types[draft.cateringType];
  // Transport is worked out from the place of the event once that is chosen.
  const keys = COMPONENT_KEYS.filter((key) => components[key].mode === "optional" && !(key === "transport" && draft.zoneId));
  if (keys.length === 0) return null;
  return (
    <PlanCard id="extras" title={t("title")} help={t("help")}>
      <ul className="divide-y divide-line border-y border-line">
        {keys.map((key) => {
          const chosen = draft.components.find((c) => c.key === key);
          const { rule } = components[key];
          const id = `extra-${key}`;
          return (
            <li key={key} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
              <Checkbox
                id={id}
                checked={Boolean(chosen)}
                disabled={locks.services}
                onCheckedChange={(on) =>
                  edit((d) => ({
                    components: [...d.components.filter((c) => c.key !== key), ...(on === true ? [{ key, qty: firstQuantity(rule) }] : [])],
                  }))
                }
              />
              <label htmlFor={id} className="flex min-h-11 min-w-0 flex-1 flex-col justify-center">
                <span className="font-medium">{names(key)}</span>
                <RulePrice rule={rule} />
              </label>
              {chosen && needsQuantity(rule) ? (
                <Quantity
                  name={names(key)}
                  value={chosen.qty}
                  disabled={locks.services}
                  onValueChange={(qty) => edit((d) => ({ components: d.components.map((c) => (c.key === key ? { ...c, qty } : c)) }))}
                />
              ) : null}
            </li>
          );
        })}
      </ul>
    </PlanCard>
  );
}

export function Quantity({ name, value, disabled, onValueChange }: { name: string; value: number | null; disabled?: boolean; onValueChange: (qty: number | null) => void }) {
  const t = useTranslations("builder.services");
  return (
    <div className="w-24">
      <CountInput aria-label={t("quantity", { name })} value={value ?? 0} disabled={disabled} onValueChange={(n) => onValueChange(n || null)} />
    </div>
  );
}

/** Services next to the food (PKG-05). The ones a package always contains cannot be taken out. */
export function ServicesEditor({ required, suggested }: { required: string[]; suggested: string[] }) {
  const t = useTranslations("builder.services");
  const { draft, edit, config, locks } = useBuilder();
  const nameOf = useServiceName();
  const change = (id: string, patch: Partial<DraftService>) =>
    edit((d) => ({ services: d.services.map((s) => (s.serviceId === id ? { ...s, ...patch } : s)) }));
  return (
    <PlanCard id="services" title={t("title")} help={t(draft.services.length === 0 ? "none" : "help")}>
      {draft.services.length > 0 ? (
        <ul className="divide-y divide-line border-y border-line">
          {draft.services.map((s) => {
            const name = nameOf(s.serviceId);
            const rules = config.services[s.serviceId]?.rules ?? [];
            const rule = rules.find((r) => (s.ruleId ? r.id === s.ruleId : r.isDefault)) ?? rules[0];
            const fixed = required.includes(s.serviceId);
            return (
              <li key={s.serviceId} className="flex flex-col gap-2 py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 pt-2">
                    <p className="font-medium">{name}</p>
                    {config.services[s.serviceId] ? (
                      <RulePrice rule={rule} />
                    ) : (
                      <p className="text-small font-medium text-danger">{t("unavailable")}</p>
                    )}
                  </div>
                  {fixed ? (
                    <Badge className="mt-2.5">{t("always")}</Badge>
                  ) : locks.services ? null : (
                    <IconButton
                      label={t("remove", { name })}
                      onClick={() =>
                        edit((d) => ({ services: d.services.filter((x) => x.serviceId !== s.serviceId) }), { kind: "service", serviceId: s.serviceId })
                      }
                    >
                      <XIcon aria-hidden="true" />
                    </IconButton>
                  )}
                </div>
                {rules.length > 1 || needsQuantity(rule) ? (
                  <div className="flex flex-wrap items-center gap-3">
                    {rules.length > 1 ? (
                      <div className="min-w-48 flex-1">
                        <VariantSelect name={name} rules={rules} value={rule?.id ?? ""} locked={locks.services} onValueChange={(next) => change(s.serviceId, next)} />
                      </div>
                    ) : null}
                    {needsQuantity(rule) ? (
                      <Quantity name={name} value={s.qty} disabled={locks.services} onValueChange={(qty) => change(s.serviceId, { qty })} />
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      {locks.services ? null : <AddService suggested={suggested} />}
    </PlanCard>
  );
}

export function useServiceName(): (id: string) => string {
  const t = useTranslations("builder.issues");
  const locale = useLocale() as "en" | "bn";
  const { config, setup } = useBuilder();
  return (id) => (config.services[id]?.name ?? setup.choices?.goneServices.find((s) => s.id === id)?.name)?.[locale] ?? t("something");
}

export function VariantSelect({
  name,
  rules,
  value,
  locked,
  onValueChange,
}: {
  name: string;
  rules: readonly PricingServiceRule[];
  value: string;
  locked: boolean;
  onValueChange: (choice: Pick<DraftService, "ruleId" | "qty">) => void;
}) {
  const t = useTranslations("builder.services");
  const locale = useLocale() as "en" | "bn";
  const label = (r: PricingServiceRule) => r.name[locale] || t("standard");
  if (locked) return <p className="text-small text-charcoal-muted">{label(rules.find((r) => r.id === value) ?? rules[0]!)}</p>;
  return (
    <ChoiceSelect
      aria-label={t("variant", { name })}
      value={value}
      onValueChange={(id) => {
        const rule = rules.find((r) => r.id === id);
        onValueChange({ ruleId: rule?.isDefault ? "" : id, qty: firstQuantity(rule) });
      }}
      options={rules.map((r) => ({ value: r.id, label: label(r) }))}
    />
  );
}

function AddService({ suggested }: { suggested: string[] }) {
  const t = useTranslations("builder.services");
  const locale = useLocale() as "en" | "bn";
  const { setup, draft, edit, config } = useBuilder();
  const [q, setQ] = React.useState("");
  const words = q.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const free = setup.choices!.services.filter((s) => {
    const text = [s.name.en, s.name.bn, s.category.en, s.category.bn].join(" ").toLocaleLowerCase();
    return !draft.services.some((x) => x.serviceId === s.id) && words.every((w) => text.includes(w));
  });
  // What the owner suggests for this package comes first, the rest stays in the owner's order.
  const first = free.filter((s) => suggested.includes(s.id));
  const groups: [string, typeof free][] = first.length > 0 ? [[t("suggested"), first]] : [];
  for (const s of free.filter((x) => !first.includes(x))) {
    const title = s.category[locale];
    const group = groups.find(([name]) => name === title);
    if (group) group[1].push(s);
    else groups.push([title, [s]]);
  }
  const add = (id: string) =>
    edit((d) => {
      const rules = config.services[id]?.rules ?? [];
      return { services: [...d.services, { serviceId: id, ruleId: "", qty: firstQuantity(rules.find((r) => r.isDefault) ?? rules[0]) }] };
    });
  return (
    <Dialog onOpenChange={() => setQ("")}>
      <DialogTrigger asChild>
        <Button variant="secondary" className="mt-4">
          <PlusIcon aria-hidden="true" />
          {t("add")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{t("add")}</DialogTitle>
          <DialogDescription>{t("addBody")}</DialogDescription>
        </DialogHeader>
        <SearchInput value={q} onValueChange={setQ} placeholder={t("search")} />
        {groups.length === 0 ? <p role="status">{t("noMatch")}</p> : null}
        {groups.map(([title, services]) => (
          <section key={title}>
            <h3 className="font-display text-h4 text-forest">{title}</h3>
            <ul className="divide-y divide-line">
              {services.map((s) => {
                const rules = config.services[s.id]?.rules ?? [];
                return (
                  <li key={s.id} className="flex items-center gap-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{s.name[locale]}</p>
                      <RulePrice rule={rules.find((r) => r.isDefault) ?? rules[0]} />
                    </div>
                    <Button variant="secondary" size="sm" onClick={() => add(s.id)} aria-label={t("addNamed", { name: s.name[locale] })}>
                      {t("addShort")}
                    </Button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </DialogContent>
    </Dialog>
  );
}

/** Special requirements in the customer's own words (PKG-05). */
export function NotesField() {
  const t = useTranslations("builder.notes");
  const { draft, edit } = useBuilder();
  return (
    <PlanCard id="notes" title={t("title")}>
      <Field label={t("label")} help={t("help")}>
        <Textarea rows={4} maxLength={2000} value={draft.notes} onChange={(e) => edit(() => ({ notes: e.target.value }))} />
      </Field>
    </PlanCard>
  );
}
