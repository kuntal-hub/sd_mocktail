import { test as base, expect, type Page } from "@playwright/test";

export type AppLocale = "en" | "bn";

interface ConsoleEntry {
  text: string;
  url: string;
}

interface Fixtures {
  /** The language of this project (en-360, bn-768, …). */
  appLocale: AppLocale;
  /** Opens a path in the project's language: gotoLocale("/") → /en or /bn. Returns the HTTP status. */
  gotoLocale: (path: string) => Promise<number | undefined>;
  /** Console errors and uncaught page errors; any left at the end of the test fail it. */
  consoleErrors: ConsoleEntry[];
  /**
   * URLs a test expects to answer 404 (a not-found page). The browser logs that 404 as a console
   * error; it is ignored only for these URLs.
   */
  expectedNotFound: Set<string>;
}

export const test = base.extend<Fixtures>({
  appLocale: ["en", { option: true }],

  expectedNotFound: async ({}, provide) => {
    await provide(new Set<string>());
  },

  consoleErrors: async ({ page, expectedNotFound }, provide) => {
    const errors: ConsoleEntry[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push({ text: msg.text(), url: msg.location().url });
    });
    page.on("pageerror", (err) => errors.push({ text: err.message, url: page.url() }));
    await provide(errors);
    const unexpected = errors.filter(
      (e) => !(e.text.includes("status of 404") && expectedNotFound.has(e.url)),
    );
    expect(unexpected.map((e) => `${e.text} (${e.url})`), "console errors on the page").toEqual([]);
  },

  gotoLocale: async ({ page, appLocale, consoleErrors }, provide) => {
    void consoleErrors; // attach the console listener before the first navigation
    await provide(async (path: string) => {
      const suffix = path === "/" ? "" : path;
      const response = await page.goto(`/${appLocale}${suffix}`);
      return response?.status();
    });
  },
});

/** §0.3: no screen may scroll sideways at any tested width. */
export async function expectNoHorizontalScroll(page: Page): Promise<void> {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth, `page is ${scrollWidth}px wide in a ${innerWidth}px window`).toBeLessThanOrEqual(
    innerWidth,
  );
}

export { expect };
