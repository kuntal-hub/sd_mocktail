import type { Page } from "@playwright/test";
import account_bn from "../../messages/bn/account.json";
import account_en from "../../messages/en/account.json";
import panel_bn from "../../messages/bn/panel.json";
import panel_en from "../../messages/en/panel.json";
import {
  authText,
  emailedCode,
  ownAddress,
  PASSWORD,
  registerCustomer,
  registerVendor,
  signIn,
  signInOwner,
  SLOW_ON_PURPOSE,
  uniqueEmail, openSection } from "../helpers/accounts";
import { expect, test } from "../helpers/fixtures";
import { expectAccessible, shot } from "../helpers/screens";

const accountText = (locale: "en" | "bn") => (locale === "bn" ? account_bn : account_en);
const panelText = (locale: "en" | "bn") => (locale === "bn" ? panel_bn : panel_en);

/** Phones and tablets sign out from the end of the page, wide screens from the header. */
async function signOut(page: Page, locale: "en" | "bn") {
  await page.getByRole("button", { name: panelText(locale).signOut }).filter({ visible: true }).click();
  await expect(page).toHaveURL(new RegExp(`/${locale}/login$`));
}

/**
 * The wrong role gets the ordinary "not found" screen (SEC-02), and nothing of the panel is in the
 * response either: no sections, no sign-out button, no name (D-094).
 */
async function expectRefused(page: Page, path: string, shell: "PanelShell" | "AdminShell") {
  const html = await (await page.request.get(path)).text();
  expect(html, `${path} sends its panel`).not.toContain(shell === "AdminShell" ? "Business Profile" : "/account/profile");
  expect(html, `${path} is marked noindex`).toContain("noindex");
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/could not be found|খুঁজে পাওয়া যায়নি/);
  await expect(page.getByRole("navigation")).toHaveCount(0);
}

test.beforeEach(async ({ page, consoleErrors }) => {
  void consoleErrors;
  await ownAddress(page);
});

test("sign-in and registration pages fit and read well", async ({ page, appLocale }, info) => {
  for (const path of ["login", "vendor-login", "register", "vendor-register", "forgot-password", "verify-email", "privacy"]) {
    await page.goto(`/${appLocale}/${path}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await shot(page, info, path);
  }
});

test("a customer registers, signs out and signs in again", async ({ page, appLocale }, info) => {
  const email = await registerCustomer(page, appLocale);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Ananya Test");
  await shot(page, info, "account-home");
  await signOut(page, appLocale);

  await page.goto(`/${appLocale}/account`);
  await expect(page).toHaveURL(new RegExp(`/${appLocale}/login\\?next=`));
  await signIn(page, appLocale, email);
  await expect(page).toHaveURL(new RegExp(`/${appLocale}/account$`), SLOW_ON_PURPOSE);
});

test("a customer looks after their own account", async ({ page, appLocale }, info) => {
  const t = accountText(appLocale);
  const f = authText(appLocale).fields;
  const email = await registerCustomer(page, appLocale);
  // The bottom bar on phones and tablets, the row under the header on wide screens.
  const panel = panelText(appLocale);
  const sections = page.getByRole("navigation", { name: panel.sections });
  await openSection(page, panel.account.profile);
  await expect(page).toHaveURL(new RegExp(`/${appLocale}/account/profile$`));
  if (page.viewportSize()!.width >= 1024) {
    await expect(sections.getByRole("link", { name: panel.account.profile })).toHaveAttribute("aria-current", "page");
  }
  // Next.js keeps the pages before this one hidden in the document; a fresh load leaves one form.
  await page.goto(`/${appLocale}/account/profile`);
  await expect(page.getByLabel(f.email)).toHaveValue(email);

  await page.getByLabel(f.name).fill("Ananya Roy");
  await page.getByRole("button", { name: t.save, exact: true }).click();
  await expect(page.getByText(t.saved)).toBeVisible();
  // A second save must work too: the page has to have picked up the new version.
  await page.getByLabel(f.name).fill("Ananya Sen");
  await page.getByRole("button", { name: t.save, exact: true }).click();
  await expect(page.getByText(t.saved)).toBeVisible();

  await page.getByRole("button", { name: t.addresses.add }).click();
  await page.getByLabel(t.addresses.label).fill("Home");
  await page.getByLabel(t.addresses.line1).fill("1 Lake Road");
  await page.getByLabel(t.addresses.city).fill("Kolkata");
  await page.getByLabel(t.addresses.pin).fill("70");
  await page.getByRole("button", { name: t.addresses.save }).click();
  await expect(page.getByLabel(t.addresses.pin)).toHaveAttribute("aria-invalid", "true");
  await page.getByLabel(t.addresses.pin).fill("700029");
  await page.getByRole("button", { name: t.addresses.save }).click();
  await expect(page.getByText("1 Lake Road, Kolkata 700029")).toBeVisible();

  await page.getByRole("switch", { name: t.emails.updates }).click();
  await expect(page.getByText(t.saved).last()).toBeVisible();
  await page.getByRole("button", { name: t.deletion.ask }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: t.deletion.ask }).click();
  await expect(page.getByRole("button", { name: t.deletion.withdraw })).toBeVisible();
  await shot(page, info, "account-profile");

  await page.reload();
  await expect(page.getByLabel(f.name)).toHaveValue("Ananya Sen");
  await expect(page.getByRole("switch", { name: t.emails.updates })).not.toBeChecked();
  await page.getByRole("button", { name: t.deletion.withdraw }).click();
  await expect(page.getByRole("button", { name: t.deletion.ask })).toBeVisible();

  await page.goto(`/${appLocale}/account/notifications`);
  await shot(page, info, "account-notifications");
});

test("the owner reads notifications and changes the wording", async ({ page, appLocale, browser }, info) => {
  test.skip(appLocale !== "en", "owner panel is English only");
  const visitor = await (await browser.newContext()).newPage();
  await ownAddress(visitor);
  await registerVendor(visitor, "en");
  await visitor.context().close();

  await signInOwner(page);
  await expect(page.getByRole("link", { name: /Notifications, \d+ unread/ })).toBeVisible();
  await page.goto("/admin/notifications");
  await expect(page.getByText("New vendor to approve: Test Flowers").first()).toBeVisible();
  await shot(page, info, "admin-notifications");

  await page.goto("/admin/notifications?view=wording");
  await page.getByText("Vendor suspended").click();
  await page.getByLabel("Title in English").filter({ visible: true }).fill("{nothing}");
  await page.getByRole("button", { name: "Save" }).filter({ visible: true }).click();
  await expect(page.getByLabel("Title in English").filter({ visible: true })).toHaveAttribute("aria-invalid", "true");
  await page.getByLabel("Title in English").filter({ visible: true }).fill("{business} is paused");
  await page.getByRole("button", { name: "Save" }).filter({ visible: true }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  await shot(page, info, "admin-notification-wording");

  await page.goto("/admin/notifications?view=emails");
  await expect(page.getByText("New vendor to approve: Test Flowers").filter({ visible: true }).first()).toBeVisible();
  // The test server has no mail account, so nothing may be called sent.
  await expect(page.getByText("Not sent, only logged").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Sent", { exact: true })).toHaveCount(0);
  await shot(page, info, "admin-emails");
});

test("a customer signs in with an emailed code", async ({ page, appLocale }) => {
  const t = authText(appLocale);
  const email = await registerCustomer(page, appLocale);
  await signOut(page, appLocale);
  await page.getByRole("radio", { name: t.login.withCode }).click();
  await expect(page.locator("input[type=password]"), "nothing is kept from before signing out").toHaveCount(0);
  await page.getByLabel(t.fields.email).fill(email);
  await page.getByRole("button", { name: t.login.sendCode }).click();
  await page.getByLabel(t.fields.code).fill(await emailedCode(email, 2));
  await page.getByRole("button", { name: t.login.submit, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/${appLocale}/account$`), SLOW_ON_PURPOSE);
});

test("a forgotten password can be replaced", async ({ page, appLocale }, info) => {
  const t = authText(appLocale);
  const email = await registerCustomer(page, appLocale);
  await signOut(page, appLocale);
  await page.goto(`/${appLocale}/forgot-password`);
  await page.getByLabel(t.fields.email).fill(email);
  await page.getByRole("button", { name: t.forgot.submitEmail }).click();
  await page.getByLabel(t.fields.code).fill(await emailedCode(email, 2));
  await page.getByLabel(t.fields.newPassword, { exact: true }).fill("a brand new secret");
  await shot(page, info, "forgot-password-code");
  await page.getByRole("button", { name: t.forgot.submit }).click();
  await expect(page.getByText(t.login.passwordChanged)).toBeVisible();

  await signIn(page, appLocale, email, PASSWORD);
  await expect(page.getByText(t.errors.invalidCredentials)).toBeVisible();
  await signIn(page, appLocale, email, "a brand new secret");
  await expect(page).toHaveURL(new RegExp(`/${appLocale}/account$`), SLOW_ON_PURPOSE);
});

test("a new vendor sees only the waiting screen", async ({ page, appLocale }, info) => {
  const email = await registerVendor(page, appLocale);
  const t = panelText(appLocale);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(t.vendor.status.pending.title);
  await expect(page.getByRole("navigation", { name: t.sections })).toHaveCount(0);
  await shot(page, info, "vendor-pending");
  await expectRefused(page, `/${appLocale}/account`, "PanelShell");
  await expectRefused(page, "/admin", "AdminShell");

  await page.goto(`/${appLocale}/vendor`);
  await signOut(page, appLocale);
  await page.goto(`/${appLocale}/vendor`);
  await expect(page).toHaveURL(/login\?next=/);
  await signIn(page, appLocale, email, PASSWORD, "vendor-login");
  await expect(page).toHaveURL(new RegExp(`/${appLocale}/vendor$`));
  await expect(page.getByRole("heading", { level: 1 }).filter({ visible: true })).toHaveText(t.vendor.status.pending.title);
});

test("mistakes are explained next to the field and nothing typed is lost", async ({ page, appLocale }, info) => {
  const t = authText(appLocale);
  await page.goto(`/${appLocale}/register`);
  await page.getByLabel(t.fields.name).fill("Ananya Test");
  await page.getByLabel(t.fields.phone).fill("12345");
  await page.getByRole("button", { name: t.register.submit }).click();
  await expect(page.getByLabel(t.fields.email)).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByLabel(t.fields.phone)).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByRole("checkbox")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByLabel(t.fields.name)).toHaveValue("Ananya Test");
  await shot(page, info, "register-errors");
});

test("an unknown address looks the same as a wrong password", async ({ page, appLocale }) => {
  await signIn(page, appLocale, uniqueEmail("nobody"));
  await expect(page.getByText(authText(appLocale).errors.invalidCredentials)).toBeVisible();
});

test("the owner signs in at the separate door and out again", async ({ page, appLocale }, info) => {
  test.skip(appLocale !== "en", "owner panel is English only");
  await page.goto("/admin/brand-preview");
  await expect(page).toHaveURL(/\/admin\/sign-in\?next=%2Fadmin%2Fbrand-preview$/);
  await shot(page, info, "owner-sign-in");
  await signInOwner(page);
  await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
  await shot(page, info, "admin-dashboard");
  const menu = page.getByRole("button", { name: "Menu" });
  if (await menu.isVisible()) {
    await menu.click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.waitForTimeout(400); // the sheet slides in; contrast is measured once it is still
    await expectAccessible(page, "owner menu");
    await page.screenshot({ path: `e2e/.screenshots/admin-menu-${info.project.name}.png` });
  }
  await expect(page.getByRole("navigation", { name: "Owner panel" }).filter({ visible: true })).toBeVisible();
  for (const path of ["/en/account", "/en/vendor"]) await expectRefused(page, path, "PanelShell");
  await page.goto("/admin");
  if (await menu.isVisible()) await menu.click();
  await page.getByRole("button", { name: "Sign out" }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/admin\/sign-in$/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/sign-in$/);
});
