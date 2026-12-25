import type { Page } from "@playwright/test";
import { expect, expectNoHorizontalScroll, test } from "../helpers/fixtures";
import { shot } from "../helpers/screens";

/** Every public page at every size and in both languages: no errors, no sideways scroll, accessible. */
const PAGES = {
  home: "/",
  services: "/services",
  "service-category": "/services/decoration",
  service: "/services/decoration/mandap",
  catering: "/catering",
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

test("unknown services and themes answer 404", async ({ gotoLocale, expectedNotFound, baseURL, appLocale }, info) => {
  test.skip(!info.project.name.endsWith("1440"), "the same at every size");
  for (const path of ["/services/none", "/services/catering/none", "/themes/none"]) {
    expectedNotFound.add(`${baseURL}/${appLocale}${path}`);
    expect(await gotoLocale(path), path).toBe(404);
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

test("the plate counts dishes and carries them to the quote form", async ({ page, gotoLocale, appLocale }) => {
  await gotoLocale("/");
  const dish = (en: string, bn: string) => page.getByRole("button", { name: appLocale === "en" ? en : bn, exact: true });
  await dish("Mutton kosha", "কষা মাংস").click();
  await dish("Basanti pulao", "বাসন্তী পোলাও").click();
  await expect(dish("Mutton kosha", "কষা মাংস")).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("link", { name: appLocale === "en" ? "Ask for a quote with this plate" : /থালা/ }).click();
  await expect(page).toHaveURL(/\/quote\?dishes=kosha(%2C|,)pulao/);
  await expect(page.getByText(appLocale === "en" ? "Mutton kosha" : "কষা মাংস")).toBeVisible();
});

test("the gallery filters and opens pictures", async ({ page, gotoLocale, appLocale }) => {
  await gotoLocale("/gallery?event=wedding");
  const pictures = page.locator("main li button");
  await expect(pictures.first()).toBeVisible();
  const count = await pictures.count();
  await gotoLocale("/gallery");
  await expect.poll(() => pictures.count()).toBeGreaterThan(count);
  await pictures.first().click();
  const dialog = page.locator("dialog[open]");
  await expect(dialog).toContainText(appLocale === "en" ? "Sample picture" : "নমুনা ছবি");
  await page.keyboard.press("ArrowRight");
  await expect(dialog).toContainText(/2/);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(pictures.first()).toBeFocused();
});
