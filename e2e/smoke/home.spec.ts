import { expect, expectNoHorizontalScroll, test } from "../helpers/fixtures";

test.describe("temporary home page", () => {
  test("shows the business name in the page language", async ({ page, gotoLocale, appLocale }) => {
    await gotoLocale("/");
    await expect(page.locator("html")).toHaveAttribute("lang", appLocale);
    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading).toHaveText(
      appLocale === "bn" ? "এসডি মকটেল অ্যান্ড ইভেন্ট ম্যানেজমেন্ট" : "SD Mocktail & Event Management",
    );
    await expectNoHorizontalScroll(page);
  });

  test("switches language and keeps the page", async ({ page, gotoLocale, appLocale }) => {
    await gotoLocale("/");
    const other = appLocale === "en" ? "bn" : "en";
    await page.getByRole("link", { name: appLocale === "en" ? "বাংলায় দেখুন" : "View in English" }).click();
    await expect(page).toHaveURL(new RegExp(`/${other}$`));
    await expect(page.locator("html")).toHaveAttribute("lang", other);
  });

  test("shows a translated not-found page for unknown paths", async ({
    page,
    gotoLocale,
    appLocale,
    expectedNotFound,
    baseURL,
  }) => {
    expectedNotFound.add(`${baseURL}/${appLocale}/no-such-page`);
    expect(await gotoLocale("/no-such-page")).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      appLocale === "bn" ? "পেজটি খুঁজে পাওয়া যায়নি" : "This page could not be found",
    );
    await expectNoHorizontalScroll(page);
  });

  test("redirects the bare address to a language", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/(en|bn)$/);
  });
});

test("share image is linked and served (LOGO-04)", async ({ page, request, gotoLocale }) => {
  await gotoLocale("/");
  const content = await page.locator('meta[property="og:image"]').first().getAttribute("content");
  expect(content, "og:image is absolute (metadataBase from APP_URL)").toMatch(/^https?:\/\//);
  // The host comes from APP_URL at build time; the path must serve the image from this server.
  const { pathname, search } = new URL(content!);
  const res = await request.get(pathname + search);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("image/png");
});

test("health route reports the database", async ({ request }) => {
  const res = await request.get("/api/health");
  expect(res.status()).toBe(200);
  expect(await res.json()).toMatchObject({ status: "ok", database: "ok" });
});
