"use client";

import { useLocale, useTranslations } from "next-intl";
import { AlponaDivider } from "@/components/brand/alpona";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useBuilder } from "./builder-context";
import { MenuText } from "../menu-text";

/** How the menu reads as a whole (MB-05). */
export function MenuPreview() {
  const t = useTranslations("builder");
  const locale = useLocale() as "en" | "bn";
  const { draft, dishInfo } = useBuilder();
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="secondary">{t("preview.open")}</Button>
      </DialogTrigger>
      <DialogContent className="bg-ivory text-center">
        <div className="flex flex-col items-center gap-2 pt-6">
          <DialogTitle className="text-h2">{draft.name || t("preview.title")}</DialogTitle>
          <DialogDescription className={draft.guests > 0 ? undefined : "sr-only"}>
            {draft.guests > 0 ? t("preview.guests", { count: draft.guests }) : t("preview.body")}
          </DialogDescription>
          <AlponaDivider className="mt-2 max-w-64 text-gold-ink" />
        </div>
        <MenuText
          or={t("preview.or")}
          sections={draft.sections.map((s) => ({
            title: s.title[locale] || s.title.en,
            // Only what will be served; the choices that were not taken are not part of the menu.
            places: s.slots.map((slot) => slot.options.filter((o) => o.isDefault).map((o) => dishInfo(o.menuItemId).name[locale])),
          }))}
        />
      </DialogContent>
    </Dialog>
  );
}
