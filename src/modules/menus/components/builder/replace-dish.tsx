"use client";

import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { PublicDish } from "@/modules/food/dto";
import { menuDishIds, replaceDish } from "../../edit";
import { useBuilder } from "./builder-context";
import { DishFacts, DishFinder } from "./dish-browser";

/** Another dish for the same place (MB-03): the owner's suggestions and the same kind first. */
export function ReplaceDish({ slotKey, dishId, onClose }: { slotKey: string; dishId: string; onClose: () => void }) {
  const t = useTranslations("builder.replace");
  const locale = useLocale() as "en" | "bn";
  const { setup, draft, dishInfo, edit, locks, places } = useBuilder();
  const old = dishInfo(dishId);
  const onMenu = new Set(menuDishIds(draft.sections));
  const free = setup.dishes.dishes.filter((d) => !onMenu.has(d.id) && !(locks.premium && d.premium));
  const suggested = old.alternativeIds.flatMap((id) => free.find((d) => d.id === id) ?? []);
  const same = free.filter((d) => d.categoryId === old.categoryId && !suggested.includes(d));
  const pick = (dish: PublicDish) => {
    edit((d) => ({ sections: replaceDish(d.sections, slotKey, dishId, dish.id, places) }));
    onClose();
  };
  const button = (dish: PublicDish) => (
    <Button variant="secondary" size="sm" onClick={() => pick(dish)} aria-label={`${t("choose")}: ${dish.name[locale]}`}>
      {t("choose")}
    </Button>
  );
  const group = (title: string, dishes: PublicDish[]) =>
    dishes.length === 0 ? null : (
      <section>
        <h3 className="font-display text-h4 text-forest">{title}</h3>
        <ul className="divide-y divide-line">
          {dishes.map((dish) => (
            <li key={dish.id} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{dish.name[locale]}</p>
                <DishFacts dish={dish} />
              </div>
              {button(dish)}
            </li>
          ))}
        </ul>
      </section>
    );

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{t("title", { dish: old.name[locale] })}</DialogTitle>
          <DialogDescription>{t("body")}</DialogDescription>
        </DialogHeader>
        {group(t("suggested"), suggested)}
        {group(t("same"), same)}
        <section>
          <h3 className="mb-3 font-display text-h4 text-forest">{t("others")}</h3>
          <DishFinder dishes={free.filter((d) => !suggested.includes(d) && !same.includes(d))} action={button} />
        </section>
      </DialogContent>
    </Dialog>
  );
}
