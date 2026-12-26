import { mkdir, writeFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import sharp from "sharp";
import { expect, test } from "../helpers/fixtures";

/*
 * The hero glass (ANIM-05, §5.7): 3D where the device suits it, the still picture everywhere else.
 * RENDER_HERO=1 also writes the still pictures in public/hero from the real scene:
 *   $env:RENDER_HERO=1; pnpm exec playwright test e2e/site/hero.spec.ts --project=en-1440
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
/** The 3D code waits for a first sign of the visitor. */
const move = async (page: Page) => {
  await page.mouse.move(200, 300);
  await page.mouse.move(260, 340);
};

const threeFiles = (page: Page) => {
  const files: string[] = [];
  page.on("response", async (r) => {
    if (r.url().includes("/_next/static/chunks/") && (await r.text().catch(() => "")).includes("WebGLRenderer")) files.push(r.url());
  });
  return files;
};

const hero = (page: Page) => page.locator("[data-hero-glass]");

test.beforeEach(({}, info) => {
  test.skip(!info.project.name.startsWith("en-"), "the same in both languages");
});

test("draws the glass in 3D on a device that can", async ({ page, gotoLocale }, info) => {
  test.skip(info.project.name !== "en-1440", "one size is enough for drawing");
  test.setTimeout(120_000);
  await allowSlowDrawing(page);
  const files = threeFiles(page);
  await gotoLocale("/");
  await page.waitForTimeout(1500);
  expect(files, "nothing is fetched before the visitor moves").toEqual([]);
  await move(page);
  await expect(hero(page)).toHaveAttribute("data-hero-glass", "3d", { timeout: 60_000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: "e2e/.screenshots/hero-3d.png" });
  if (process.env.RENDER_HERO === "1") {
    await page.addStyleTag({ content: "[data-hero-glass]{position:fixed!important;inset:0 auto auto 0!important;width:960px!important;max-width:none!important;height:1200px!important}" });
    await page.waitForTimeout(4000);
    const url = await page.evaluate(() => document.querySelector<HTMLCanvasElement>("[data-hero-glass] canvas")!.toDataURL("image/png"));
    const png = Buffer.from(url.split(",")[1]!, "base64");
    await mkdir("public/hero", { recursive: true });
    const write = async (width: number, type: "avif" | "webp") =>
      writeFile(`public/hero/glass-${width}.${type}`, await sharp(png).resize({ width, height: (width * 5) / 4, fit: "contain", background: "#0000" })[type]({ quality: type === "avif" ? 60 : 82 }).toBuffer());
    await Promise.all([write(480, "avif"), write(960, "avif"), write(960, "webp")]);
  }
});

test("keeps the still picture without a graphics chip, and never fetches the 3D code", async ({ page, gotoLocale }, info) => {
  const files = threeFiles(page);
  await noGraphicsChip(page);
  await gotoLocale("/");
  await move(page);
  await page.waitForTimeout(3000);
  await expect(hero(page)).toHaveAttribute("data-hero-glass", "still");
  await expect(hero(page).locator("canvas")).toHaveCount(0);
  await page.screenshot({ path: `e2e/.screenshots/hero-no-webgl-${info.project.name}.png` });
  expect(files).toEqual([]);
});

test("keeps the still picture for reduced motion and for data saver", async ({ page, gotoLocale }, info) => {
  const files = threeFiles(page);
  await allowSlowDrawing(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await gotoLocale("/");
  await move(page);
  await page.waitForTimeout(2500);
  await expect(hero(page)).toHaveAttribute("data-hero-glass", "still");
  await page.screenshot({ path: `e2e/.screenshots/hero-reduced-motion-${info.project.name}.png` });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() => Object.defineProperty(navigator, "connection", { value: { saveData: true }, configurable: true }));
  await gotoLocale("/");
  await page.waitForTimeout(2500);
  await expect(hero(page)).toHaveAttribute("data-hero-glass", "still");
  await page.screenshot({ path: `e2e/.screenshots/hero-data-saver-${info.project.name}.png` });
  expect(files).toEqual([]);
});
