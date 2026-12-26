import { useLocale, useTranslations } from "next-intl";
import { AlponaDivider } from "@/components/brand/alpona";
import type { SharedMenuView } from "../queries";
import { MenuText } from "./menu-text";

/** A saved menu seen through its private link: to read, and nothing else (MB-07). */
export function SharedMenu({ menu }: { menu: SharedMenuView }) {
  const t = useTranslations("builder");
  const locale = useLocale() as "en" | "bn";
  return (
    <article className="mx-auto flex w-full max-w-lg flex-col gap-8 rounded-panel border border-line bg-ivory px-5 py-8 text-center shadow-float sm:px-10">
      <header className="flex flex-col items-center gap-2">
        <h2 className="font-display text-h2 text-forest">{menu.name || t("preview.title")}</h2>
        {menu.guests > 0 ? <p>{t("preview.guests", { count: menu.guests })}</p> : null}
        <AlponaDivider className="mt-2 max-w-64 text-gold-ink" />
      </header>
      <MenuText
        or={t("preview.or")}
        sections={menu.sections.map((s) => ({ title: s.title[locale] || s.title.en, places: s.places.map((place) => place.map((dish) => dish[locale])) }))}
      />
    </article>
  );
}
