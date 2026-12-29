import type { Page } from "@playwright/test";
import { ownAddress, registerCustomer, SLOW_ON_PURPOSE } from "../helpers/accounts";
import { expect, expectNoHorizontalScroll, test } from "../helpers/fixtures";

/*
 * Screens the three usual sizes do not cover: the smallest phone, a phone on its side and a large tablet
 * held upright. Every page a visitor or customer opens has to fit them.
 */
const SHAPES = { small: { width: 320, height: 568 }, sideways: { width: 844, height: 390 }, upright: { width: 1024, height: 1366 } } as const;

const PUBLIC = [
  "/", "/services", "/services/decoration", "/services/decoration/mandap", "/catering", "/packages", "/gallery", "/themes", "/themes/bengali-traditional", "/about", "/team",
  "/service-areas", "/faq", "/reviews", "/compare", "/contact", "/quote", "/terms", "/login", "/register", "/forgot-password", "/build/event", "/build/menu", "/build/catering", "/build/service/decoration",
];
const CUSTOMER = [
  "/account", "/account/bookings", "/account/events", "/account/budget", "/account/design-studio", "/account/designs", "/account/gallery", "/account/menus", "/account/notifications",
  "/account/packages", "/account/profile", "/account/referrals", "/account/saved", "/account/services", "/account/tastings",
];

/** Things to tap or read that stand outside the window, although nothing around them scrolls. */
const outside = (page: Page) =>
  page.evaluate(() => {
    const scrolls = (el: Element) => {
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(p).overflowX)) return true;
      return false;
    };
    return [...document.querySelectorAll("h1,h2,h3,p,a[href],button,input,select,textarea,label")]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2 || getComputedStyle(el).visibility === "hidden") return false;
        return (r.right > window.innerWidth + 1 || r.left < -1) && !el.closest(".sr-only,[aria-hidden=true]") && !scrolls(el);
      })
      .map((el) => `${el.tagName} ${el.textContent?.trim().slice(0, 40)}`);
  });

async function fits(page: Page, open: (path: string) => Promise<number | undefined>, paths: readonly string[], shape: string, project: string) {
  for (const path of paths) {
    expect.soft(await open(path), path).toBe(200);
    await expect(page.getByRole("heading", { level: 1 }).first(), path).toBeVisible(SLOW_ON_PURPOSE);
    await expectNoHorizontalScroll(page);
    expect.soft(await outside(page), `outside the window on ${path}`).toEqual([]);
    await page.screenshot({ path: `e2e/.screenshots/shape-${shape}${path.replaceAll("/", "_")}-${project}.png` });
  }
}

test.beforeEach(async ({ page }, info) => {
  test.skip(!info.project.name.endsWith("-360"), "sets its own sizes");
  test.setTimeout(180_000);
  await page.emulateMedia({ reducedMotion: "reduce" });
});

for (const [shape, size] of Object.entries(SHAPES)) {
  test(`public pages fit a ${shape} screen`, async ({ page, gotoLocale }, info) => {
    await page.setViewportSize(size);
    await fits(page, gotoLocale, PUBLIC, shape, info.project.name);
  });
}

test("customer pages fit small, sideways and upright screens", async ({ page, gotoLocale, appLocale }, info) => {
  await ownAddress(page);
  await registerCustomer(page, appLocale);
  for (const [shape, size] of Object.entries(SHAPES)) {
    await page.setViewportSize(size);
    await fits(page, gotoLocale, CUSTOMER, shape, info.project.name);
  }
});