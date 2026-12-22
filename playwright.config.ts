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

export default defineConfig<{ appLocale: "en" | "bn" }>({
  testDir: "e2e",
  outputDir: "test-results",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: widths.flatMap((w) =>
    languages.map((lang) => ({
      name: `${lang}-${w.name}`,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: w.width, height: w.height },
        isMobile: false,
        appLocale: lang,
      },
    })),
  ),
  webServer: {
    command: "pnpm exec tsx scripts/e2e-server.ts",
    url: `${baseURL}/en`,
    timeout: 300_000,
    reuseExistingServer: !process.env.CI,
    stdout: "pipe",
    stderr: "pipe",
  },
});
