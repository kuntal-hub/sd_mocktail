import type { Page } from "@playwright/test";
import { ownAddress, signInOwner } from "../helpers/accounts";
import { expect, test } from "../helpers/fixtures";
import { shot } from "../helpers/screens";

test.beforeEach(async ({ page, consoleErrors, appLocale }) => {
  test.skip(appLocale !== "en", "owner panel is English only");
  test.slow();
  void consoleErrors;
  await ownAddress(page);
  await signInOwner(page);
});

const heading = (page: Page, name: string | RegExp) => expect(page.getByRole("heading", { level: 1, name })).toBeVisible();

test("services and categories", async ({ page }, info) => {
  await page.goto("/admin/service-categories");
  await heading(page, "Service Categories");
  await shot(page, info, "admin-service-categories");
  await page.goto("/admin/service-categories/new");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByLabel("Name in English")).toHaveAttribute("aria-invalid", "true");
  await shot(page, info, "admin-service-category-new");

  await page.goto("/admin/services");
  await shot(page, info, "admin-services");
  await page.getByRole("searchbox").fill("mandap");
  await page.getByRole("searchbox").press("Enter");
  await page.getByRole("link", { name: "Mandap", exact: true }).click();
  await heading(page, "Mandap");
  await shot(page, info, "admin-service");
  await page.getByRole("link", { name: "Add a price" }).click();
  await heading(page, /price/i);
  await page.getByLabel("How is it charged?").click();
  await page.getByRole("option", { name: "One price, by number of guests" }).click();
  await shot(page, info, "admin-service-price");
  await page.goto("/admin/services/new");
  await shot(page, info, "admin-service-new");
});

test("catering types, dishes and dish categories", async ({ page }, info) => {
  await page.goto("/admin/catering");
  await page.getByRole("radio", { name: "Food and serving" }).click();
  await page.getByLabel("How is serving charged?").click();
  await page.getByRole("option", { name: "On its own" }).click();
  await page.getByRole("button", { name: "Set the price of Serving staff" }).click();
  await shot(page, info, "admin-catering-types");

  await page.getByRole("link", { name: "Dishes", exact: true }).click();
  await expect(page.getByRole("link", { name: "Mutton Kosha" })).toBeVisible();
  await page.getByText("Quick add").click();
  await page.getByRole("checkbox", { name: "Choose Mutton Kosha" }).check();
  await expect(page.getByRole("region", { name: "Change the chosen dishes" })).toBeVisible();
  await shot(page, info, "admin-dishes");
  await page.goto("/admin/catering/dishes?view=counter");
  await page.getByRole("link", { name: /fuchka/i }).first().click();
  await expect(page.getByLabel("How is the counter charged?")).toBeVisible();
  await shot(page, info, "admin-dish-counter");
  await page.goto("/admin/catering/dishes/new");
  await page.getByLabel("Class").click();
  await page.getByRole("option", { name: "Premium" }).click();
  await shot(page, info, "admin-dish-new");
  await page.goto("/admin/catering/dishes/import");
  await page.locator("input[type=file]").setInputFiles({
    name: "dishes.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("name_en,category,diet\nBad Dish,no-such-category,veg\n"),
  });
  await expect(page.getByText("Nothing was changed.", { exact: false })).toBeVisible();
  await shot(page, info, "admin-dish-import");
  await page.goto("/admin/catering/dish-categories");
  await shot(page, info, "admin-dish-categories");
});

test("menus", async ({ page }, info) => {
  await page.goto("/admin/menus");
  await shot(page, info, "admin-menus");
  await page.getByRole("link", { name: /Bengali Wedding/ }).first().click();
  await heading(page, /Bengali Wedding/);
  await expect(page.getByText("19 places on the menu, 18 items for the plate rate.", { exact: false })).toBeVisible();
  await shot(page, info, "admin-menu");
  await page.goto("/admin/menus/new");
  await page.getByRole("button", { name: "Add as a draft" }).click();
  await expect(page.getByLabel("Name in English")).toHaveAttribute("aria-invalid", "true");
  await shot(page, info, "admin-menu-new");
});

test("rates and prices", async ({ page }, info) => {
  await page.goto("/admin/catering/pricing");
  await heading(page, "Catering Pricing Manager");
  // Typed but not saved: the calculator uses it, the database does not.
  await page.getByRole("textbox", { name: "Rate for 7–10 items, 100–199 guests" }).fill("abc");
  await page.getByRole("button", { name: "Save as a new version" }).click();
  await expect(page.getByRole("textbox", { name: "Rate for 7–10 items, 100–199 guests" })).toHaveAttribute("aria-invalid", "true");
  await shot(page, info, "admin-rates-error");
  await page.getByRole("textbox", { name: "Rate for 7–10 items, 100–199 guests" }).fill("300");
  await expect(page.getByRole("region", { name: "3. Try it" }).getByText("₹30,000").first()).toBeVisible();
  await shot(page, info, "admin-rates");

  for (const view of ["services", "zones", "discounts", "tax", "history"]) {
    await page.goto(`/admin/pricing?view=${view}`);
    await heading(page, "Pricing Management");
    await shot(page, info, `admin-pricing-${view}`);
  }
  await page.getByRole("link", { name: "Version 1", exact: true }).click();
  await heading(page, "Version 1");
  await shot(page, info, "admin-rates-old");
  await page.goto("/admin/pricing/zones/new");
  await page.getByRole("button", { name: "Add place" }).click();
  await shot(page, info, "admin-zone-new");
  await page.goto("/admin/pricing/discounts/new");
  await shot(page, info, "admin-discount-new");
  await page.goto("/admin/settings/translations");
  await heading(page, "Missing Bengali");
  await shot(page, info, "admin-translations");
});

/** All tests share one business, so only one of them saves. Amounts are test values. */
test("a saved price reaches the customer's price, and old rates stay readable", async ({ page }, info) => {
  test.skip(info.project.name !== "en-1440", "changes the one shared business");
  test.setTimeout(240_000);

  await page.goto("/admin/catering/pricing");
  await page.getByRole("radio", { name: "Complete catering" }).click();
  const first = page.getByRole("textbox", { name: "Rate for 1–6 items, 1–99 guests" });
  await first.click();
  await page.keyboard.type("500");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("textbox", { name: "Rate for 7–10 items, 1–99 guests" })).toBeFocused();
  await page.keyboard.type("600");
  await page.getByLabel("Note").fill("Browser test rates");
  await page.getByRole("button", { name: "Save as a new version" }).click();
  await expect(page.getByText("Saved. New estimates use these rates", { exact: false })).toBeVisible();
  await page.goto("/admin/pricing?view=history");
  await expect(page.getByRole("row", { name: /Browser test rates/ })).toBeVisible();
  await page.getByRole("link", { name: "Version 1", exact: true }).click();
  await expect(page.getByText("₹500"), "version 1 had no rates").toHaveCount(0);

  await page.goto("/admin/services?q=mandap");
  await page.getByRole("link", { name: "Mandap", exact: true }).click();
  await page.getByRole("link", { name: "Add a price" }).click();
  await page.getByLabel("How is it charged?").click();
  await page.getByRole("option", { name: "One price for the event" }).click();
  await page.getByLabel("Selling price").fill("20000");
  await page.getByRole("button", { name: "Save price" }).click();
  await heading(page, "Mandap");
  await expect(page.getByText("₹20,000").first()).toBeVisible();
  await shot(page, info, "admin-service-priced");

  await page.goto("/admin/catering/dishes");
  await page.getByText("Quick add").click();
  await page.getByLabel("Name in English").fill("Browser Test Dish");
  await page.getByLabel("Category", { exact: true }).first().click();
  await page.getByRole("option").first().click();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Added: Browser Test Dish.")).toBeVisible();

  await page.goto("/admin/menus");
  await page.getByRole("link", { name: /Bengali Wedding/ }).first().click();
  const original = page.url();
  await page.getByRole("button", { name: "Make a copy" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Make a copy" }).click();
  await expect(page.getByText("This is the copy.", { exact: false })).toBeVisible();
  await expect(page).not.toHaveURL(original);
  await expect(page.getByText("Draft", { exact: true }).filter({ visible: true }).first()).toBeVisible();
  // Next.js keeps the page we came from, hidden; only roles leave hidden fields out.
  await page.getByRole("textbox", { name: "Name in English" }).fill("Browser test menu");
  await page.getByRole("button", { name: "Add a place" }).first().click();
  await page.getByRole("combobox", { name: /^Dish for place/ }).filter({ hasText: "Choose a dish" }).click();
  await page.getByPlaceholder("Search in English or Bengali").fill("Browser");
  await page.getByRole("option", { name: /Browser Test Dish/ }).click();
  await expect(page.getByText("20 places on the menu, 19 items", { exact: false }).filter({ visible: true })).toBeVisible();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved.", { exact: true })).toBeVisible();

  await page.goto("/admin/pricing/zones/new");
  await page.getByLabel("Name in English").fill("Browser test area");
  await page.getByLabel("PIN codes").fill("700019");
  await page.getByRole("button", { name: "Add area" }).click();
  await expect(page.getByRole("link", { name: "Browser test area" })).toBeVisible();
  await page.goto("/admin/pricing/discounts/new");
  await page.getByLabel("Name in English").fill("Browser test offer");
  await page.getByLabel("Percentage").fill("5");
  await page.getByRole("button", { name: "Add discount" }).click();
  await expect(page.getByRole("link", { name: "Browser test offer" })).toBeVisible();
  await shot(page, info, "admin-discounts-filled");

  await page.goto("/admin/security?view=changes&kind=money");
  const log = page.getByRole("table");
  await expect(log.getByText("Complete catering 1–6 items, 1–99 guests", { exact: false }).first()).toBeVisible();
  await expect(log.getByText(/\{"|\[\{|\[object|\b[0-9a-f]{24}\b/), "no code in the change log").toHaveCount(0);
  await shot(page, info, "admin-change-log-prices");

  await page.goto("/admin/setup");
  for (const step of ["Plate rates", "Service prices", "Dishes"]) {
    await expect(page.getByRole("listitem").filter({ has: page.getByRole("link", { name: step }) }).getByText("Done")).toBeVisible();
  }
  await page.goto("/admin/settings/translations");
  await expect(page.getByRole("link", { name: "Browser Test Dish" })).toBeVisible();
});
