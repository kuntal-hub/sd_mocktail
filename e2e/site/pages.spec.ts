import type { Page } from "@playwright/test";
import site_bn from "../../messages/bn/site.json";
import site_en from "../../messages/en/site.json";
import { builderPage, dishName } from "../helpers/builder";
import { expect, expectNoHorizontalScroll, test } from "../helpers/fixtures";
import { shot } from "../helpers/screens";

/** Every public page at every size and in both languages: no errors, no sideways scroll, accessible. */
const PAGES = {
  home: "/",
  services: "/services",
  "service-category": "/services/decoration",
  service: "/services/decoration/mandap",
  catering: "/catering",
  packages: "/packages",
  gallery: "/gallery",
  themes: "/themes",
  theme: "/themes/bengali-traditional",
  about: "/about",
  team: "/team",
  areas: "/service-areas",
  faq: "/faq",
  reviews: "/reviews",
  contact: "/contact",
  quote: "/quote",
  terms: "/terms",
  privacy: "/privacy",
  cancellation: "/cancellation-refund",
} as const;

/** Scrolls through the page once, so lazy pictures load and first-view entrances have played. */
async function walk(page: Page) {
  await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += window.innerHeight * 0.6) {
      window.scrollTo({ top: y, behavior: "instant" });
      await new Promise((r) => setTimeout(r, 120));
    }
    window.scrollTo({ top: 0, behavior: "instant" });
    await new Promise((r) => setTimeout(r, 400));
  });
}

for (const [name, path] of Object.entries(PAGES)) {
  test(`${name} page`, async ({ page, gotoLocale, appLocale }, info) => {
    test.setTimeout(90_000);
    await page.emulateMedia({ reducedMotion: "reduce" }); // still screens; motion has its own tests
    expect(await gotoLocale(path)).toBe(200);
    await expect(page.locator("html")).toHaveAttribute("lang", appLocale);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await walk(page);
    await shot(page, info, `site-${name}`);
    // Bengali pages must not fall back to English headings (LANG-01).
    if (appLocale === "bn") await expect(page.getByRole("heading", { level: 1 })).toHaveText(/[\u0980-\u09ff]/);
  });
}

/*
 * Next.js starts sending these pages before it knows that the address is unknown, so the status stays 200 and
 * it adds "noindex" instead (its own documentation, loading.md "Status codes"). Search engines leave them out.
 */
test("unknown services and themes say so and stay out of search engines", async ({ page, gotoLocale, appLocale }, info) => {
  test.skip(!info.project.name.endsWith("1440"), "the same at every size");
  for (const path of ["/services/none", "/services/catering/none", "/themes/none", "/packages/none"]) {
    await gotoLocale(path);
    await expect(page.getByRole("heading", { level: 1 }), path).toHaveText(appLocale === "en" ? "This page could not be found" : /[\u0980-\u09ff]/);
    await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
  }
});

test("menus open, close and lead on", async ({ page, gotoLocale, appLocale }, info) => {
  await gotoLocale("/");
  const wide = info.project.name.endsWith("1440");
  if (!wide) {
    await page.getByRole("button", { name: appLocale === "en" ? "Menu" : "মেনু", exact: true }).click();
    await expect(page.locator("#site-menu")).toBeVisible();
    await expectNoHorizontalScroll(page);
    await page.screenshot({ path: `e2e/.screenshots/site-menu-${info.project.name}.png` });
    await page.keyboard.press("Escape");
    await expect(page.locator("#site-menu")).toBeHidden();
    await page.getByRole("button", { name: appLocale === "en" ? "Menu" : "মেনু", exact: true }).click();
  }
  const menu = wide ? page.locator("header nav").first() : page.locator("#site-menu");
  await menu.getByRole("link", { name: appLocale === "en" ? "Themes" : "থিম", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/${appLocale}/themes$`));
  await expect(page.locator("#site-menu")).toBeHidden();
});

/** No rate is set here, so the engine answers "Price on Request"; prices.spec.ts sees it calculate. */
test("the plate counts dishes and carries them to the menu builder and the quote form (LP-04)", async ({ page, gotoLocale, appLocale }) => {
  const t = (appLocale === "bn" ? site_bn : site_en).home.plate;
  await gotoLocale("/");
  const dish = (slug: string) => page.getByRole("button", { name: dishName(slug, appLocale), exact: true });
  await expect(dish("mutton-kosha")).toHaveAttribute("aria-pressed", "true"); // a small meal is on it already
  await page.getByRole("button", { name: t.clear }).click();
  await expect(page.getByText(t.empty)).toBeVisible();
  await dish("mutton-kosha").click();
  await dish("basanti-pulao").click();
  await expect(page.getByTestId("plate-price").locator('[data-status="ON_REQUEST"]')).toBeVisible();
  await page.getByLabel(t.guests, { exact: true }).selectOption("200");
  await page.getByRole("link", { name: t.builder }).click();
  await expect(page).toHaveURL(/\/build\/menu\?dishes=mutton-kosha(%2C|,)basanti-pulao&guests=200/);
  const b = builderPage(page, appLocale);
  await expect(b.guests).toHaveValue("200");
  await b.show("plan");
  await expect(b.rows).toHaveCount(2);

  await gotoLocale("/");
  await page.getByRole("button", { name: t.clear }).click();
  await dish("mutton-kosha").click();
  await dish("basanti-pulao").click();
  await page.getByRole("link", { name: t.quote }).click();
  await expect(page).toHaveURL(/\/quote\?dishes=kosha(%2C|,)pulao/);
  await expect(page.locator("main section li").getByText(t.dishes.kosha)).toBeVisible();
});

test("a menu on the catering page opens in the menu builder (PUB-05)", async ({ page, gotoLocale, appLocale }) => {
  const t = (appLocale === "bn" ? site_bn : site_en).catering;
  await gotoLocale("/catering");
  await expect(page.getByRole("link", { name: t.plan })).toHaveAttribute("href", `/${appLocale}/build/catering`);
  await page.getByRole("link", { name: t.menus.use }).click();
  await expect(page).toHaveURL(/\/build\/menu\?template=/);
  const b = builderPage(page, appLocale);
  await b.show("plan");
  await expect(b.rows.first()).toBeVisible();
  expect(await b.rows.count()).toBeGreaterThan(10);
});

test("the gallery filters and opens pictures", async ({ page, gotoLocale, appLocale }) => {
  const site = appLocale === "bn" ? site_bn : site_en;
  await gotoLocale("/gallery?event=wedding");
  const pictures = page.locator("main li button");
  await expect(pictures.first()).toBeVisible();
  const count = await pictures.count();
  await gotoLocale("/gallery");
  await expect.poll(() => pictures.count()).toBeGreaterThan(count);
  // Another test may have a photo of its own in front for a moment, so open the first sample.
  const sample = page.locator("main li").filter({ hasText: site.common.sample }).locator("button").first();
  await sample.click();
  const dialog = page.locator("dialog[open]");
  await expect(dialog).toContainText(site.common.sample);
  const before = await dialog.textContent();
  await page.keyboard.press("ArrowRight");
  await expect(dialog).not.toHaveText(before!);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(sample).toBeFocused();
});
