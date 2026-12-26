"use client";

import { useLocale, useTranslations } from "next-intl";
import { ServiceIllustration } from "@/components/brand/illustrations";
import { Checkbox } from "@/components/ui/checkbox";
import { useBuilder } from "@/modules/menus/components/builder/builder-context";
import { toggleCategory } from "../../wizard";

/** Which services the event needs (BME-02, step 3). What is chosen here decides the steps that follow. */
export function CategoryCards() {
  const t = useTranslations("event.services");
  const locale = useLocale() as "en" | "bn";
  const { draft, edit, setup } = useBuilder();
  const { categories, services } = setup.choices!;
  return (
    <fieldset>
      <legend className="sr-only">{t("title")}</legend>
      <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,16rem),1fr))]">
        {categories.map((category) => (
          <label
            key={category.id}
            className="relative flex cursor-pointer items-start gap-3 rounded-panel border border-line-strong bg-white p-4 hover:border-forest has-data-[state=checked]:border-forest has-data-[state=checked]:bg-ivory-deep"
          >
            <Checkbox
              className="mt-0.5"
              aria-label={category.name[locale]}
              checked={draft.categoryIds.includes(category.id)}
              onCheckedChange={() => edit((d) => toggleCategory(d, category, services))}
            />
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{category.name[locale]}</span>
              {category.summary[locale] ? <span className="mt-0.5 block text-small text-charcoal-muted">{category.summary[locale]}</span> : null}
            </span>
            {category.key ? <ServiceIllustration kind={category.key} className="size-11 shrink-0 text-forest" aria-hidden="true" /> : null}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
