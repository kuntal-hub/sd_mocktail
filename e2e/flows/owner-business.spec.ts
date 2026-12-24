import { ownAddress, signInOwner } from "../helpers/accounts";
import { expect, test } from "../helpers/fixtures";
import { shot } from "../helpers/screens";

test.beforeEach(async ({ page, consoleErrors, appLocale }) => {
  test.skip(appLocale !== "en", "owner panel is English only");
  void consoleErrors;
  await ownAddress(page);
  await signInOwner(page);
});

test("the business profile, settings and setup guide", async ({ page }, info) => {
  await page.getByRole("link", { name: "Setup guide" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Setup guide" })).toBeVisible();
  // The test server has no mail account, and the guide must say so.
  await expect(page.getByRole("listitem").filter({ hasText: "Email account" }).getByText("To do")).toBeVisible();
  await shot(page, info, "admin-setup");

  await page.goto("/admin/settings");
  await page.getByLabel("Advance payment in %").fill("130");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByLabel("Advance payment in %")).toHaveAttribute("aria-invalid", "true");
  await shot(page, info, "admin-settings");

  await page.goto("/admin/business-profile");
  await page.getByLabel("Monday: opens at").fill("10:00");
  await page.getByLabel("Monday: closes at").fill(""); // the test below may have saved a time
  await page.getByLabel("UPI ID").fill("not a upi id");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByLabel("UPI ID")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByLabel("Monday: closes at")).toHaveAttribute("aria-invalid", "true");
  await shot(page, info, "admin-business-profile");
});

/** All tests share one business, so only one of them saves, and it puts name and logo back. */
test("a new name and logo show on the sign-in page at once", async ({ page, browser }, info) => {
  test.skip(info.project.name !== "en-1440", "changes the one shared business");
  test.slow();
  const visitorContext = await browser.newContext();
  const visitor = await visitorContext.newPage();
  await ownAddress(visitor);
  const header = visitor.locator("header");

  await page.goto("/admin/business-profile");
  const name = page.getByLabel("Name in English");
  await expect(name).not.toHaveValue("");
  const original = await name.inputValue();
  const save = async () => {
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Saved.", { exact: true })).toBeVisible();
  };
  await name.fill("Test Name Events");
  await page.getByLabel("Phone number").fill("9830012345");
  await page.getByLabel("Email", { exact: false }).first().fill("hello@example.com");
  await page.getByLabel("Address in English").fill("1 Lake Road, Kolkata");
  await page.getByLabel("Monday: opens at").fill("10:00");
  await page.getByLabel("Monday: closes at").fill("20:00");
  await page.getByLabel("Sunday: closed").check();
  await save();
  await name.fill("");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText("Saved.", { exact: true }), "a refused save must not look saved").toHaveCount(0);
  await visitor.goto("/en/login");
  await expect(header.getByText("Test Name Events")).toBeVisible();

  await page.locator("input[type=file]").setInputFiles("public/brand/icon-192.png");
  await expect(page.getByText("Your logo is in use.")).toBeVisible();
  await visitor.reload();
  const picture = header.locator("img");
  await expect(picture).toBeVisible();
  await expect
    .poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth), { message: "the picture really loads" })
    .toBeGreaterThan(0);
  await visitor.screenshot({ path: `e2e/.screenshots/login-own-logo-${info.project.name}.png` });
  await shot(page, info, "admin-business-own-logo");

  await name.fill(original);
  await save();
  await page.getByRole("button", { name: "Use Rim mark" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Use Rim mark" }).click();
  // First the question goes away: while it is open, the page behind it is hidden from getByRole.
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Your own logo" })).toHaveCount(0);
  await expect(page.getByText("Your logo is in use."), "that file is gone").toHaveCount(0);
  await visitor.reload();
  await expect(header.getByText(original)).toBeVisible();
  await expect(header.locator("img")).toHaveCount(0);
  await visitorContext.close();

  await page.goto("/admin/security?view=changes&kind=settings");
  const log = page.getByRole("table");
  await expect(log.getByText("Monday, close 20:00, open 10:00; Sunday, closed").first()).toBeVisible();
  await expect(log.getByText("Logo picture:").first()).toBeVisible();
  // {business} in a message template is the owner's own text, so look for stored records and ids.
  await expect(log.getByText(/\{"|\[\{|\[object|\b[0-9a-f]{24}\b/), "no code in the change log").toHaveCount(0);
  await shot(page, info, "admin-change-log-filled");

  await page.goto("/admin/setup");
  await expect(page.getByRole("listitem").filter({ hasText: "Business profile" }).getByText("Done")).toBeVisible();
});

test("the security page: sign-in, history, change log and roles", async ({ page }, info) => {
  await page.goto("/admin/security");
  await expect(page.getByText("This device")).toBeVisible();
  await shot(page, info, "admin-security");
  await page.getByRole("link", { name: "Sign-in history" }).click();
  await expect(page.getByText("Signed in", { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await shot(page, info, "admin-sign-ins");
  await page.getByRole("link", { name: "Change log" }).click();
  await expect(page.getByRole("link", { name: "Everything" })).toHaveAttribute("aria-current", "page");
  await shot(page, info, "admin-change-log");
  await page.getByRole("link", { name: "Who can do what" }).click();
  await expect(page.getByRole("row", { name: "Costs, profit and reports No No Yes" })).toBeVisible();
  await shot(page, info, "admin-roles");
});
