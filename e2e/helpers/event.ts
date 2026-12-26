import type { Page } from "@playwright/test";
import event_bn from "../../messages/bn/event.json";
import event_en from "../../messages/en/event.json";
import { SEED_ADD_ONS, SEED_CATEGORIES, SEED_EVENT_TYPES } from "../../src/modules/catalog/seed-data";
import { builderPage } from "./builder";
import { type AppLocale, expect } from "./fixtures";

export const eventText = (locale: AppLocale) => (locale === "bn" ? event_bn : event_en);
export type Step = keyof typeof event_en.steps.names;
export const nameIn = (list: readonly { slug: string; en: string; bn: string }[], slug: string, locale: AppLocale) => list.find((x) => x.slug === slug)![locale];

/** The event builder as a person uses it. */
export function wizard(page: Page, locale: AppLocale) {
  const t = eventText(locale);
  const b = builderPage(page, locale);
  const box = (name: string) => page.getByRole("textbox", { name: new RegExp(`^${name}`) });
  const at = (step: Step) => expect(page.getByRole("heading", { level: 2, name: t.steps.names[step], exact: true }).first()).toBeVisible();
  return {
    t,
    b,
    box,
    at,
    /** The one below the step; phones have a second one in the bar with the price. */
    next: async (step: Step) => {
      await page.getByRole("button", { name: t.continue, exact: true }).filter({ visible: true }).first().click();
      await at(step);
    },
    /** Straight to a step: from the row of steps, or from the list on a small screen. */
    open: async (step: Step) => {
      const all = page.getByRole("button", { name: t.steps.all, exact: true });
      if (await all.isVisible()) await all.click();
      await page.getByRole("button", { name: t.steps.names[step], exact: true }).filter({ visible: true }).click();
      await at(step);
    },
    choose: async (label: string, option: string) => {
      await page.getByRole("combobox", { name: new RegExp(`^${label}`) }).click();
      await page.getByRole("option", { name: option, exact: true }).click();
    },
    category: (slug: string) => page.getByRole("checkbox", { name: nameIn(SEED_CATEGORIES, slug, locale), exact: true }),
    service: (slug: string) => page.getByRole("checkbox", { name: nameIn(SEED_ADD_ONS, slug, locale) }),
    send: page.getByRole("button", { name: t.send.button, exact: true }),
  };
}

/** Occasion, guests and place: all that a request needs besides what is wanted. */
export async function basics(page: Page, locale: AppLocale, guests: string) {
  const w = wizard(page, locale);
  await w.choose(w.b.t.basics.eventType, nameIn(SEED_EVENT_TYPES, "wedding", locale));
  await w.b.guests.fill(guests);
  await w.box(w.t.details.place).fill("Salt Lake, Kolkata");
}
