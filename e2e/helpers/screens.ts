import AxeBuilder from "@axe-core/playwright";
import type { Page, TestInfo } from "@playwright/test";
import { expect, expectNoHorizontalScroll } from "./fixtures";

/** Contrast, labels and names on every screen; tests passed once with an unreadable menu. */
export async function expectAccessible(page: Page, name: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  const found = violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
  expect(found, `accessibility on ${name}`).toEqual([]);
}

/** Checks a finished screen and keeps a picture of it in e2e/.screenshots/. */
export async function shot(page: Page, info: TestInfo, name: string) {
  await expect(page, "the new page has its title").toHaveTitle(/\S/); // it can arrive after the content
  await expectNoHorizontalScroll(page);
  await expectAccessible(page, name);
  await page.screenshot({ path: `e2e/.screenshots/${name}-${info.project.name}.png`, fullPage: true });
}
