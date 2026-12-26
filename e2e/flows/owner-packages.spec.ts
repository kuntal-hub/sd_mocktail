import { ownAddress, signInOwner } from "../helpers/accounts";
import { expect, test } from "../helpers/fixtures";
import { shot } from "../helpers/screens";

test("the owner sees the unpriced base package and the builder (PKG-02, PKG-03)", async ({ page, consoleErrors, appLocale }, info) => {
  test.skip(appLocale !== "en", "owner panel is English only");
  test.slow();
  void consoleErrors;
  await ownAddress(page);
  await signInOwner(page);
  await page.goto("/admin/packages");
  await expect(page.getByRole("heading", { level: 1, name: "Packages" })).toBeVisible();
  await shot(page, info, "admin-packages");
  await page.getByRole("link", { name: "Catering Base Package" }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Catering Base Package" })).toBeVisible();
  await expect(page.getByText("No services. The package is catering only.")).toBeVisible();
  await shot(page, info, "admin-package");

  await page.goto("/admin/packages/new");
  await page.getByRole("button", { name: "Add as a draft" }).click();
  await expect(page.getByLabel("Name in English")).toHaveAttribute("aria-invalid", "true");
  await page.getByLabel("Fewest guests").fill("200");
  await expect(page.getByText("The number of guests the base price is for must fit.")).toBeVisible();
  await page.getByLabel("Add a service to the package").click();
  await page.getByPlaceholder("Search services").fill("mandap");
  await page.getByRole("option", { name: "Mandap" }).first().click();
  await expect(page.getByRole("checkbox", { name: "Always included" })).toBeVisible();
  await shot(page, info, "admin-package-new");
});
