import type { Locator, Page } from "@playwright/test";
import builder_bn from "../../messages/bn/builder.json";
import builder_en from "../../messages/en/builder.json";
import ui_bn from "../../messages/bn/ui.json";
import ui_en from "../../messages/en/ui.json";
import { SEED_DISHES } from "../../src/modules/food/seed-data";
import { expect, type AppLocale } from "./fixtures";

export const builderText = (locale: AppLocale) => (locale === "bn" ? builder_bn : builder_en);
export const uiText = (locale: AppLocale) => (locale === "bn" ? ui_bn : ui_en);
/** Fills {name} style places; texts with plurals are matched by other means. */
export const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key]));
export const dishName = (slug: string, locale: AppLocale) => SEED_DISHES.find((d) => d.slug === slug)![locale];

/** The builder's screen as a person uses it, at any width and in either language. */
export function builderPage(page: Page, locale: AppLocale) {
  const t = builderText(locale);
  const wide = (page.viewportSize()?.width ?? 0) >= 1280;
  const tab = (at: 0 | 1) => page.getByRole("radiogroup", { name: t.menu.tabs }).getByRole("radio").nth(at);
  const show = async (part: "dishes" | "plan") => {
    if (!wide) await tab(part === "dishes" ? 0 : 1).click();
  };
  const menu = page.getByRole("region", { name: t.editor.title });
  const rows = menu.locator("[data-slot-key]");
  const dishes = page.getByRole("region", { name: t.dishes.title });
  const search = dishes.getByRole("searchbox");
  const button = (text: string, slug: string, inside: Locator = menu) =>
    inside.getByRole("button", { name: fill(text, { dish: dishName(slug, locale) }), exact: true });
  return {
    t,
    show,
    menu,
    rows,
    dishes,
    search,
    button,
    guests: page.getByRole("textbox", { name: t.basics.guests }),
    status: page.getByTestId("save-status"),
    add: async (...slugs: string[]) => {
      await show("dishes");
      for (const slug of slugs) {
        await search.fill(dishName(slug, "en"));
        await button(t.dishes.addDish, slug, dishes).click();
        await expect(button(t.dishes.removeDish, slug, dishes)).toBeVisible();
      }
      await search.fill("");
      await show("plan");
    },
    /** The dishes in their present order. */
    order: () => rows.locator("p.font-medium").allInnerTexts(),
    /** The part of the price panel that is on the screen: the panel itself, or the bar and its sheet on a phone. */
    total: page.locator('[data-slot="price-summary-bar"], aside').filter({ visible: true }).last(),
  };
}
