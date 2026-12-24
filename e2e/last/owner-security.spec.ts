import type { Page } from "@playwright/test";
import { appCode } from "../../tests/setup/totp";
import { ownAddress, signInOwner } from "../helpers/accounts";
import { expect, test } from "../helpers/fixtures";
import { shot } from "../helpers/screens";
import { E2E_OWNER } from "../helpers/server-config";

/**
 * Runs after all other tests (playwright.config.ts → "last"): with two-step sign-in on, no other
 * test could sign the one owner in. It switches it off again at the end.
 */
test("two-step sign-in, recovery codes and devices", async ({ page, browser, consoleErrors }, info) => {
  void consoleErrors;
  test.slow();
  await ownAddress(page);
  await signInOwner(page);
  await page.goto("/admin/security");

  await page.getByRole("button", { name: "Set up two-step sign-in" }).click();
  const password = page.getByLabel("Your password", { exact: true });
  await expect(password, "the keyboard follows").toBeFocused();
  await password.fill("not my password");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(password).toHaveAttribute("aria-invalid", "true");
  await password.fill(E2E_OWNER.password);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("img", { name: "QR code for the authenticator app" })).toBeVisible();
  await shot(page, info, "admin-two-step-setup");
  await page.setViewportSize({ width: 360, height: 780 });
  await shot(page, info, "admin-two-step-setup-phone");
  const key = (await page.getByTestId("two-step-key").textContent())!;
  await page.getByLabel("6-digit code").fill(appCode(key));
  await page.getByRole("button", { name: "Switch on" }).click();

  await expect(page.getByRole("heading", { name: "Save your recovery codes" })).toBeFocused();
  const codes = await page.getByTestId("recovery-code").allTextContents();
  expect(codes).toHaveLength(10);
  await shot(page, info, "admin-recovery-codes-phone");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("button", { name: "I have saved them" }).click();
  await expect(page.getByText("10 recovery codes left.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("10 recovery codes left."), "still signed in, and still on").toBeVisible();

  // Another device: the password is no longer enough.
  const other = await (await browser.newContext()).newPage();
  await ownAddress(other);
  await enterPassword(other);
  await expect(other).toHaveURL(/\/admin\/two-factor$/);
  await shot(other, info, "admin-two-factor");
  await other.goto("/admin");
  await expect(other, "the panel stays closed").toHaveURL(/\/admin\/sign-in/);
  await enterPassword(other);
  await other.getByLabel("6-digit code").fill(appCode(key));
  await other.getByRole("button", { name: "Continue" }).click();
  await expect(other).toHaveURL(/\/admin$/);

  // The owner signs that device out from the first one.
  await page.reload();
  const theirs = page.getByRole("button", { name: "Sign out", exact: true }).and(page.locator("main button"));
  await theirs.first().click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByText("The device is signed out.")).toBeVisible();
  await page.getByRole("button", { name: "Sign out other devices" }).click();
  await expect(page.getByText(/other device/).filter({ hasText: /signed (in|out)\./ }).first()).toBeVisible();
  await expect(theirs, "only this device is left").toHaveCount(0);
  await other.goto("/admin");
  await expect(other).toHaveURL(/\/admin\/sign-in/);

  // Without the phone: a recovery code, which then counts down.
  await enterPassword(other);
  await other.getByRole("button", { name: "I do not have my phone" }).click();
  await other.getByLabel("Recovery code").fill(codes[0]!);
  await other.getByRole("button", { name: "Continue" }).click();
  await expect(other).toHaveURL(/\/admin$/);
  await other.context().close();
  await page.reload();
  await expect(page.getByText("9 recovery codes left.")).toBeVisible();

  await page.getByRole("link", { name: "Sign-in history" }).click();
  await expect(page.getByText("Signed in with a recovery code").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Two-step sign-in switched on").filter({ visible: true }).first()).toBeVisible();

  await page.goto("/admin/security");
  await page.getByRole("button", { name: "Switch off" }).click();
  await password.fill(E2E_OWNER.password);
  await page.getByRole("button", { name: "Switch off" }).click();
  await expect(page.getByRole("button", { name: "Set up two-step sign-in" })).toBeVisible();
});

async function enterPassword(page: Page) {
  await page.goto("/admin/sign-in");
  await page.getByLabel("Email").fill(E2E_OWNER.email);
  await page.getByLabel("Password", { exact: true }).fill(E2E_OWNER.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}
