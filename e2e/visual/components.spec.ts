import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, expectNoHorizontalScroll, test } from "../helpers/fixtures";

/**
 * Task 1C.11: the component gallery at 320, 360, 768, 1024 and 1440 px in English and Bengali.
 * Screenshots go to e2e/.screenshots/ for review. Each project covers its own width; the 1440
 * projects also cover 320 and 1024 so all five widths are checked in both languages.
 */
const PATH = "/dev/components";

async function openGallery(page: Page, locale: string) {
  await page.goto(`/${locale}${PATH}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  // The gallery body streams in after "today" is read; wait for its last section and the fonts.
  await expect(page.locator("#g-upload")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

test.describe("component gallery", () => {
  test("renders every section without sideways scroll and is screenshotted", async ({ page, appLocale, consoleErrors }, testInfo) => {
    void consoleErrors;
    const own = page.viewportSize()!;
    const sizes = own.width === 1440 ? [{ width: 320, height: 720 }, { width: 1024, height: 768 }, own] : [own];
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const size of sizes) {
      await page.setViewportSize(size);
      await openGallery(page, appLocale);
      const sections = page.locator("main section[id^='g-']");
      await expect(sections).toHaveCount(11);
      await expect(page.getByText("ক্ষ জ্ঞ ষ্ণ ন্দ্র র্ক স্ত্রী শ্রীশ্রী প্রজাপতয়ে নমঃ অন্নপ্রাশন").first()).toBeVisible();
      await expectNoHorizontalScroll(page);
      await page.screenshot({ path: `e2e/.screenshots/components-${appLocale}-${size.width}.png`, fullPage: true });
    }
    testInfo.annotations.push({ type: "widths", description: sizes.map((s) => s.width).join(", ") });
  });

  test("prices use true tabular digits", async ({ page, appLocale, consoleErrors }) => {
    void consoleErrors;
    test.skip(page.viewportSize()!.width !== 1440, "font check once per language");
    await openGallery(page, appLocale);
    const widths = await page.getByTestId("tabular-digits").evaluate((list) => {
      const measure = (text: string) => {
        const span = document.createElement("span");
        span.className = "tabular-nums";
        span.textContent = text;
        list.appendChild(span);
        const w = span.getBoundingClientRect().width;
        span.remove();
        return w;
      };
      return ["1111111111", "0000000000", "4444444444", "8888888888"].map(measure);
    });
    for (const w of widths) expect(Math.abs(w - widths[0]!)).toBeLessThan(0.5);
  });

  test("touch targets are at least 44 px on a phone", async ({ browser, appLocale }) => {
    test.skip(test.info().project.name !== `${appLocale}-360`, "phone check runs in the 360 projects");
    const context = await browser.newContext({ viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true, baseURL: test.info().project.use.baseURL });
    const page = await context.newPage();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openGallery(page, appLocale);
    const small = await page.locator("main").evaluate((main) => {
      const out: string[] = [];
      const targets = main.querySelectorAll<HTMLElement>("button, a[href], select, input:not([type=hidden]), [role=combobox], [role=checkbox], [role=radio], [role=switch]");
      for (const el of targets) {
        if (el.closest(".sr-only") || el.classList.contains("sr-only")) continue;
        if (el.matches("[data-slot=breadcrumb-link]")) continue; // inline text links are exempt (WCAG 2.5.8)
        // Radix adds hidden native inputs next to its controls for forms; they cannot be tapped or focused.
        if (el.closest("[aria-hidden='true']") || getComputedStyle(el).pointerEvents === "none") continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue; // not shown at this width
        let w = r.width;
        let h = r.height;
        const after = getComputedStyle(el, "::after");
        if (after.content !== "none" && after.position === "absolute") {
          w = Math.max(w, r.width - parseFloat(after.left) - parseFloat(after.right));
          h = Math.max(h, r.height - parseFloat(after.top) - parseFloat(after.bottom));
        }
        if (w < 43.5 || h < 43.5) out.push(`${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40)}" ${Math.round(w)}x${Math.round(h)}`);
      }
      return out;
    });
    expect(small).toEqual([]);
    await context.close();
  });

  test("has no axe violations (WCAG 2.2 AA)", async ({ page, appLocale, consoleErrors }) => {
    void consoleErrors;
    test.skip(page.viewportSize()!.width === 768, "axe runs at phone and desktop widths");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openGallery(page, appLocale);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    const summary = results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 4).join(" | ")}`);
    expect(summary).toEqual([]);
  });

  test("dialogs work from the keyboard and return focus", async ({ page, appLocale, consoleErrors }) => {
    void consoleErrors;
    test.skip(page.viewportSize()!.width !== 1440, "keyboard check once per language");
    await openGallery(page, appLocale);
    const trigger = page.locator("#g-overlays").getByRole("button").first();
    await trigger.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test("entrances leave every block visible after scrolling", async ({ page, appLocale, consoleErrors }) => {
    void consoleErrors;
    test.skip(page.viewportSize()!.width !== 360, "motion check at phone width");
    await openGallery(page, appLocale);
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < height; y += 500) {
      await page.mouse.wheel(0, 500);
      await page.waitForTimeout(60);
    }
    const cards = page.locator("[data-stagger] > *");
    await expect(cards).toHaveCount(3);
    await expect.poll(async () => cards.evaluateAll((els) => els.map((e) => getComputedStyle(e).opacity))).toEqual(["1", "1", "1"]);
    await expect.poll(async () => page.locator("[data-reveal]").evaluate((e) => getComputedStyle(e).opacity)).toBe("1");
  });
});
