import { ownAddress, signInOwner } from "../helpers/accounts";
import { expect, expectNoHorizontalScroll, test } from "../helpers/fixtures";

/** LOGO-05: the three options on forest and ivory. The owner panel is English only, so one language. */
test.describe("brand preview", () => {
  test("shows all three logo options", async ({ page, appLocale, consoleErrors }, testInfo) => {
    test.skip(appLocale !== "en", "owner panel is English only");
    void consoleErrors;
    await ownAddress(page);
    await signInOwner(page);
    await page.goto("/admin/brand-preview");
    await expect(page.getByRole("heading", { level: 1, name: "Brand preview" })).toBeVisible();
    for (const n of [1, 2, 3]) {
      await expect(page.getByRole("heading", { level: 2, name: new RegExp(`^Option ${n}:`) })).toBeVisible();
    }
    await expect(page.getByRole("img", { name: "SD Mocktail & Event Management" }).first()).toBeVisible();
    await expectNoHorizontalScroll(page);
    await page.screenshot({
      path: `e2e/.screenshots/brand-preview-${testInfo.project.name}.png`,
      fullPage: true,
    });
  });
});
