import { defineConfig, devices } from "@playwright/test";

/**
 * Browser tests (§0.3 phase gate): every screen at 360, 768 and 1440 px, in English and Bengali.
 * The fixture in e2e/helpers/fixtures.ts fails a test on any console error or horizontal scroll.
 * The server (scripts/e2e-server.ts) starts its own in-memory database; no accounts are needed.
 */
const PORT = process.env.E2E_PORT ?? "3100";
const baseURL = `http://localhost:${PORT}`;

const widths = [
  { name: "360", width: 360, height: 780 },
  { name: "768", width: 768, height: 1024 },
  { name: "1440", width: 1440, height: 900 },
] as const;
const languages = ["en", "bn"] as const;
const everySize = widths.flatMap((w) =>
  languages.map((lang) => ({
    name: `${lang}-${w.name}`,
    testIgnore: ["last/**", "prices/**"],
    use: {
      ...devices["Desktop Chrome"],
      viewport: { width: w.width, height: w.height },
      isMobile: false,
      appLocale: lang,
    },
  })),
);

export default defineConfig<{ appLocale: "en" | "bn" }>({
  testDir: "e2e",
  outputDir: "test-results",
  // The browsers, the server and the database share one computer: a step may take longer than the usual 5 seconds, above
  // all in the first minute. Speed itself is measured with Lighthouse, not here.
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    ...everySize,
    {
      // Sets rates and prices for the one shared business, so it waits for all sizes. Alone: --project=prices --no-deps
      name: "prices",
      testMatch: "prices/**/*.spec.ts",
      dependencies: everySize.map((p) => p.name),
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 }, isMobile: false, appLocale: "en" },
    },
    {
      // Changes how the one owner signs in, so it waits for all others. Alone: --project=last --no-deps
      name: "last",
      testMatch: "last/**/*.spec.ts",
      dependencies: [...everySize.map((p) => p.name), "prices"],
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 }, isMobile: false, appLocale: "en" },
    },
  ],
  webServer: {
    command: "pnpm exec tsx scripts/e2e-server.ts",
    url: `${baseURL}/en`,
    timeout: 600_000, // the build of the app is part of it
    reuseExistingServer: !process.env.CI,
    stdout: "pipe",
    stderr: "pipe",
  },
});
