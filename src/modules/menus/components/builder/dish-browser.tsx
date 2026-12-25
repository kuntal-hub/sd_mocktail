"use client";

import { CheckIcon, PlusIcon } from "lucide-react";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import { DishIllustration } from "@/components/brand/illustrations";
import { ChoiceSelect } from "@/components/forms/choice-select";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { SearchInput } from "@/components/ui/search-input";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/toggle-group";
import { formatINR } from "@/core/money";
import { cn } from "@/lib/utils";
import { DietMark } from "@/modules/food/components/diet-mark";
import type { PublicDish } from "@/modules/food/dto";
import { dishSearch, findDishes } from "@/modules/food/search";
import { addDish, menuDishIds, removeOption } from "../../edit";
import { useBuilder } from "./builder-context";

/** Find dishes (MB-01, MB-02): search in either script, filters, and one tap to add or take off. */
export function DishBrowser() {
  const t = useTranslations("builder.dishes");
  const { setup, draft, edit, places, locks } = useBuilder();
  const onMenu = React.useMemo(() => new Set(menuDishIds(draft.sections)), [draft.sections]);
  const dishes = setup.dishes.dishes.filter((d) => !(locks.premium && d.premium) || onMenu.has(d.id));

  const toggle = (dish: PublicDish) => {
    if (!onMenu.has(dish.id)) return edit((d) => ({ sections: addDish(d.sections, dish.id, places) }));
    edit(
      (d) => {
        const slot = d.sections.flatMap((s) => s.slots).find((s) => s.options.some((o) => o.menuItemId === dish.id));
        return slot ? { sections: removeOption(d.sections, slot.key, dish.id) } : null;
      },
      { kind: "removed", dishId: dish.id },
    );
  };

  return (
    <DishFinder
      dishes={dishes}
      action={(dish, name) => {
        const added = onMenu.has(dish.id);
        return (
          <Button
            variant={added ? "primary" : "secondary"}
            size="sm"
            aria-pressed={added}
            aria-label={t(added ? "removeDish" : "addDish", { dish: name })}
            onClick={() => toggle(dish)}
            className="px-3"
          >
            {added ? <CheckIcon aria-hidden="true" /> : <PlusIcon aria-hidden="true" />}
            {t(added ? "added" : "add")}
          </Button>
        );
      }}
    />
  );
}

type DietFilter = "all" | "veg" | "nonveg";

/** The searchable list by itself; "Replace" uses it with another button on every row. */
export function DishFinder({
  dishes,
  action,
  className,
}: {
  dishes: PublicDish[];
  action: (dish: PublicDish, name: string) => React.ReactNode;
  className?: string;
}) {
  const t = useTranslations("builder.dishes");
  const locale = useLocale() as "en" | "bn";
  const { setup } = useBuilder();
  const { categories } = setup.dishes;
  const [q, setQ] = React.useState("");
  const [category, setCategory] = React.useState("");
  const [diet, setDiet] = React.useState<DietFilter>("all");
  const [premium, setPremium] = React.useState(false);
  const [counter, setCounter] = React.useState(false);
  const filtered = category !== "" || diet !== "all" || premium || counter;

  const index = React.useMemo(() => dishSearch(dishes), [dishes]);
  const listed = new Set(categories.map((c) => c.id));
  const found = findDishes(index, React.useDeferredValue(q)).filter(
    (d) =>
      listed.has(d.categoryId) &&
      (!category || d.categoryId === category) &&
      (diet === "all" || d.diet === diet) &&
      (!premium || d.premium) &&
      (!counter || d.liveCounter),
  );
  const present = new Set(dishes.map((d) => d.categoryId));
  const clear = () => {
    setQ("");
    setCategory("");
    setDiet("all");
    setPremium(false);
    setCounter(false);
  };

  return (
    <div className={cn("flex flex-col gap-4", className)}>
      <SearchInput value={q} onValueChange={setQ} placeholder={t("search")} />
      <Field label={t("category")}>
        <ChoiceSelect
          value={category}
          onValueChange={setCategory}
          options={[{ value: "", label: t("allCategories") }, ...categories.filter((c) => present.has(c.id)).map((c) => ({ value: c.id, label: c.name[locale] }))]}
        />
      </Field>
      <div className="flex flex-wrap items-center gap-2">
        <SegmentedControl aria-label={t("diet")} value={diet} onValueChange={(v) => setDiet(v as DietFilter)}>
          <SegmentedControlItem value="all">{t("all")}</SegmentedControlItem>
          <SegmentedControlItem value="veg">{t("veg")}</SegmentedControlItem>
          <SegmentedControlItem value="nonveg">{t("nonveg")}</SegmentedControlItem>
        </SegmentedControl>
        <FilterChip on={premium} onToggle={() => setPremium(!premium)}>
          {t("premium")}
        </FilterChip>
        <FilterChip on={counter} onToggle={() => setCounter(!counter)}>
          {t("liveCounter")}
        </FilterChip>
      </div>
      <p className="text-small text-charcoal-muted" role="status">
        {t("found", { count: found.length })}
      </p>
      {found.length === 0 ? (
        <div className="flex flex-col items-start gap-3 py-4">
          <p>{t("none")}</p>
          {filtered || q ? (
            <Button variant="secondary" size="sm" onClick={clear}>
              {t("clear")}
            </Button>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {categories
            .map((c) => ({ c, rows: found.filter((d) => d.categoryId === c.id) }))
            .filter(({ rows }) => rows.length > 0)
            .map(({ c, rows }) => (
              <section key={c.id} aria-labelledby={`dishes-${c.id}`}>
                <h3 id={`dishes-${c.id}`} className="font-display text-h4 text-forest">
                  {c.name[locale]}
                </h3>
                <ul className="mt-1 divide-y divide-line">
                  {rows.map((dish) => (
                    <DishRow key={dish.id} dish={dish} action={action(dish, dish.name[locale])} />
                  ))}
                </ul>
              </section>
            ))}
        </div>
      )}
    </div>
  );
}

function FilterChip({ on, onToggle, children }: { on: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onToggle}
      className="inline-flex min-h-11 items-center rounded-pill border border-line-strong bg-white px-4 text-small font-medium hover:border-forest aria-pressed:border-forest aria-pressed:bg-forest aria-pressed:text-ivory"
    >
      {children}
    </button>
  );
}

function DishRow({ dish, action }: { dish: PublicDish; action: React.ReactNode }) {
  const locale = useLocale() as "en" | "bn";
  return (
    <li className="flex items-center gap-3 py-2.5">
      <DishPicture dish={dish} />
      <div className="min-w-0 flex-1">
        <p className="font-medium text-charcoal">{dish.name[locale]}</p>
        <DishFacts dish={dish} />
      </div>
      <div className="shrink-0">{action}</div>
    </li>
  );
}

/** The dish's photo, or the drawing of its category. Decorative: the name stands beside it. */
function DishPicture({ dish }: { dish: PublicDish }) {
  const { setup } = useBuilder();
  const box = "h-11 w-13 shrink-0 rounded-crisp bg-ivory-deep";
  const kind = setup.dishes.categories.find((c) => c.id === dish.categoryId)?.illustrationKey ?? "custom";
  return dish.imageUrl ? (
    <Image src={dish.imageUrl} alt="" width={104} height={88} unoptimized className={cn(box, "object-cover")} />
  ) : (
    <DishIllustration kind={kind} className={cn(box, "p-1 text-forest")} />
  );
}

/** Veg or not, premium with its extra, or a live counter. */
export function DishFacts({ dish }: { dish: PublicDish }) {
  const t = useTranslations("builder.dishes");
  const { config } = useBuilder();
  const surcharge = config.dishes[dish.id]?.surchargePaise ?? null;
  return (
    <p className="flex flex-wrap items-center gap-x-2 text-small text-charcoal-muted">
      <span className="inline-flex items-center gap-1.5">
        <DietMark diet={dish.diet} />
        {t(dish.diet)}
      </span>
      {dish.premium ? <span>{surcharge ? t("surcharge", { amount: formatINR(surcharge) }) : t("premium")}</span> : null}
      {dish.liveCounter ? <span>{t("liveCounter")}</span> : null}
    </p>
  );
}
