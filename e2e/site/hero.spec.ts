import type { Page } from "@playwright/test";
import { expect, test } from "../helpers/fixtures";

/*
 * The 3D landing page (ANIM-05, §5.7): a turning stage, services, arches and booking steps in 3D where
 * the device suits it; the same words with drawn pictures everywhere else.
 */
/** Whether the test computer has a graphics chip must not matter: play a device that has one, or has none. */
const noGraphicsChip = (page: Page) =>
  page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
const allowSlowDrawing = (page: Page) =>
  page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: object) {
      return original.call(this, type, { ...options, failIfMajorPerformanceCaveat: false, preserveDrawingBuffer: true });
    } as typeof original;
    // A test computer may draw with its processor; let it pass for a graphics chip here.
    const read = WebGL2RenderingContext.prototype.getParameter;
    WebGL2RenderingContext.prototype.getParameter = function (name: number) {
      const value = read.call(this, name) as unknown;
      return typeof value === "string" && /swiftshader|llvmpipe|software|basic render/i.test(value) ? "Test chip" : value;
    };
  });
const threeFiles = (page: Page) => {
  const files: string[] = [];
  page.on("response", async (r) => {
    if (r.url().includes("/_next/static/chunks/") && (await r.text().catch(() => "")).includes("WebGLRenderer")) files.push(r.url());
  });
  return files;
};

const stage = (page: Page) => page.locator("main section[data-stage]").first();

test.beforeEach(({}, info) => {
  test.skip(!info.project.name.startsWith("en-"), "the same in both languages");
});

test("draws the stage in 3D, and scrolling brings each service to the front", async ({ page, gotoLocale }, info) => {
  test.skip(info.project.name === "en-768", "a phone and a wide screen are enough for drawing");
  test.setTimeout(150_000);
  await allowSlowDrawing(page);
  await gotoLocale("/");
  await expect(stage(page)).toHaveAttribute("data-stage", "3d");
  await expect(stage(page)).toHaveAttribute("data-ready", "true", { timeout: 90_000 });
  await expect(stage(page).locator("canvas")).toHaveCount(1);
  await page.screenshot({ path: `e2e/.screenshots/stage-3d-${info.project.name}.png` });

  const names = stage(page).locator("li");
  await expect(names).toHaveCount(12);
  await page.evaluate(() => {
    const s = document.querySelector<HTMLElement>("main section[data-stage]")!;
    window.scrollTo({ top: s.offsetTop + s.offsetHeight - window.innerHeight, behavior: "instant" });
  });
  await expect(names.last()).toHaveAttribute("data-active", "true", { timeout: 30_000 });
  await expect(names.last().getByRole("link")).toHaveAttribute("href", "/en/services/custom");
});

test("the words of a service never stand on each other, whatever the shape of the screen", async ({ page, gotoLocale }, info) => {
  test.skip(info.project.name !== "en-360", "sets its own sizes");
  test.setTimeout(180_000);
  await allowSlowDrawing(page);
  for (const size of [{ width: 320, height: 568 }, { width: 844, height: 390 }, { width: 1024, height: 1366 }]) {
    await page.setViewportSize(size);
    await gotoLocale("/");
    await expect(stage(page)).toHaveAttribute("data-ready", "true", { timeout: 90_000 });
    await page.evaluate(() => {
      const s = document.querySelector<HTMLElement>("main section[data-stage]")!;
      window.scrollTo({ top: s.offsetTop + (s.offsetHeight - window.innerHeight) * 0.55, behavior: "instant" });
    });
    const active = stage(page).locator("li[data-active]");
    await expect(active).toHaveCSS("opacity", "1", { timeout: 30_000 });
    await expect(stage(page).locator("[data-panel]")).toHaveCSS("opacity", "1", { timeout: 30_000 });
    const [title, name, more] = await Promise.all([stage(page).locator("[data-head]"), active, stage(page).getByRole("link", { name: "All services" })].map((l) => l.boundingBox()));
    const at = `${size.width} × ${size.height}`;
    expect(name!.y, `the title ends above the service, ${at}`).toBeGreaterThanOrEqual(title!.y + title!.height);
    expect(more!.y, `the service ends above the button, ${at}`).toBeGreaterThanOrEqual(name!.y + name!.height - 1);
    expect(more!.y + more!.height, `the button is on the screen, ${at}`).toBeLessThanOrEqual(size.height);
  }
});

test("shows drawn pictures without a graphics chip, and never fetches the 3D code", async ({ page, gotoLocale }, info) => {
  const files = threeFiles(page);
  await noGraphicsChip(page);
  await gotoLocale("/");
  await expect(stage(page)).toHaveAttribute("data-stage", "still");
  await expect(page.getByAltText(/A round stage with a mandap/)).toBeVisible();
  await page.waitForTimeout(2000);
  await expect(page.locator("main canvas")).toHaveCount(0);
  await page.screenshot({ path: `e2e/.screenshots/stage-no-webgl-${info.project.name}.png` });
  expect(files).toEqual([]);
});

test("shows drawn pictures for reduced motion and for data saver", async ({ page, gotoLocale }) => {
  const files = threeFiles(page);
  await allowSlowDrawing(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await gotoLocale("/");
  await expect(stage(page)).toHaveAttribute("data-stage", "still");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() => Object.defineProperty(navigator, "connection", { value: { saveData: true }, configurable: true }));
  await gotoLocale("/");
  await expect(stage(page)).toHaveAttribute("data-stage", "still");
  await page.waitForTimeout(1500);
  expect(files).toEqual([]);
});

/* The other pages: an object beside the title, or all services passing by (docs/PAGES-REDESIGN.md). */

const top = (page: Page) => page.locator("[data-page-stage]").first();

test("the inner pages draw their object in 3D, and a tap on a service opens it", async ({ page, gotoLocale }, info) => {
  test.skip(info.project.name !== "en-1440", "one size is enough for drawing");
  test.setTimeout(180_000);
  await allowSlowDrawing(page);
  for (const path of ["/catering", "/themes", "/service-areas", "/contact"]) {
    await gotoLocale(path);
    await expect(top(page), path).toHaveAttribute("data-ready", "true", { timeout: 60_000 });
    await expect(top(page).locator("canvas")).toHaveCount(1);
  }
  await gotoLocale("/services");
  await expect(top(page)).toHaveAttribute("data-ready", "true", { timeout: 60_000 });
  await page.waitForTimeout(2500); // the objects take their places
  const box = (await top(page).boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.5);
  await expect(page).toHaveURL(/\/en\/services\/[a-z-]+$/, { timeout: 30_000 });
});

test("the inner pages show a drawn picture without a graphics chip", async ({ page, gotoLocale }) => {
  const files = threeFiles(page);
  await noGraphicsChip(page);
  for (const path of ["/services", "/catering", "/themes/royal"]) {
    await gotoLocale(path);
    await expect(top(page), path).toHaveAttribute("data-page-stage", "still");
    await expect(top(page).locator("img").first()).toBeVisible();
    await expect(page.locator("main canvas")).toHaveCount(0);
  }
  expect(files).toEqual([]);
});
