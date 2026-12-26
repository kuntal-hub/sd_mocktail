import type { Page } from "@playwright/test";
import auth_bn from "../../messages/bn/auth.json";
import panel_bn from "../../messages/bn/panel.json";
import vendor_bn from "../../messages/bn/vendor.json";
import auth_en from "../../messages/en/auth.json";
import panel_en from "../../messages/en/panel.json";
import vendor_en from "../../messages/en/vendor.json";
import { ownAddress, registerVendor, signInOwner } from "../helpers/accounts";
import { expect, test } from "../helpers/fixtures";
import { shot } from "../helpers/screens";

/** Next.js keeps earlier pages hidden in the document, so only what can be seen counts. */
const pill = (page: Page, text: string) => page.locator("[data-slot=status-pill]").filter({ visible: true, hasText: text });

/** A photo as a phone would send it, drawn by the browser itself. */
async function photo(page: Page): Promise<Buffer> {
  const data = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 2400;
    canvas.height = 1800;
    const c = canvas.getContext("2d")!;
    c.fillStyle = "#174b3b";
    c.fillRect(0, 0, 2400, 1800);
    c.fillStyle = "#d6b36a";
    for (let i = 0; i < 40; i += 1) {
      c.beginPath();
      c.arc(200 + (i % 8) * 280, 250 + Math.floor(i / 8) * 320, 90, 0, Math.PI * 2);
      c.fill();
    }
    return canvas.toDataURL("image/jpeg", 0.9).split(",")[1]!;
  });
  return Buffer.from(data, "base64");
}

test("a vendor fills in days, rates, areas and photos, and the owner decides", async ({ page, appLocale, browser }, info) => {
  test.slow();
  const bn = appLocale === "bn";
  const t = bn ? vendor_bn : vendor_en;
  const services = (bn ? auth_bn : auth_en).services;
  const panel = (bn ? panel_bn : panel_en).vendor;
  await ownAddress(page);
  const email = await registerVendor(page, appLocale);

  const ownerContext = await browser.newContext();
  const owner = await ownerContext.newPage();
  await ownAddress(owner);
  await signInOwner(owner);
  await owner.goto(`/admin/vendors?q=${encodeURIComponent(email)}`);
  await owner.getByRole("link", { name: "Test Flowers" }).filter({ visible: true }).click();
  await owner.getByRole("button", { name: "Approve", exact: true }).click();
  await owner.getByRole("alertdialog").getByRole("button", { name: "Approve" }).click();
  await expect(pill(owner, "Approved")).toBeVisible();
  const vendorUrl = owner.url();

  // Calendar: a run of days in the next month, so all of them lie in the future.
  await page.goto(`/${appLocale}/vendor/calendar`);
  await expect(page.getByText(t.calendar.empty)).toBeVisible();
  await page.locator(".rdp-button_next").click();
  const day = (n: number) => page.locator("[data-day]:not([data-outside]) button").nth(n);
  await day(9).click();
  await day(11).click();
  await page.getByRole("button", { name: t.calendar.setBlocked, exact: true }).click();
  await expect(page.locator("p[role=status]")).toContainText(t.calendar.blocked);
  await day(14).click();
  await page.getByRole("button", { name: t.calendar.setAvailable, exact: true }).click();
  await expect(day(14)).toHaveAccessibleName(new RegExp(t.calendar.available));
  await day(17).click();
  await page.getByRole("button", { name: t.calendar.setBusy, exact: true }).click();
  await expect(day(17)).toHaveAccessibleName(new RegExp(t.calendar.busy));
  await expect(day(10)).toHaveAccessibleName(new RegExp(t.calendar.blocked));
  await shot(page, info, "vendor-calendar");

  // Rates: an empty form says what is missing; a complete one goes to the owner.
  await page.goto(`/${appLocale}/vendor/services`);
  await page.getByRole("button", { name: t.rates.add }).click();
  await page.getByRole("button", { name: t.rates.send }).click();
  await expect(page.getByLabel(t.rates.work)).toHaveAttribute("aria-invalid", "true");
  await page.getByLabel(t.rates.work).fill(bn ? "20 ফুট মঞ্চের ফুলের সাজ" : "Flowers for a stage of 20 feet");
  await page.getByRole("combobox", { name: t.rates.unit }).click();
  await page.getByRole("option", { name: t.rates.units.FIXED }).click();
  await page.getByLabel(t.rates.amount).fill("12000");
  await shot(page, info, "vendor-rate-form");
  await page.getByRole("button", { name: t.rates.send }).click();
  await expect(page.getByText(t.rates.sent)).toBeVisible();
  await expect(pill(page, t.review.pending)).toBeVisible();
  await page.getByRole("button", { name: t.services.change }).click();
  await page.getByLabel(services.lighting).check();
  await page.getByRole("button", { name: t.services.send }).click();
  await expect(pill(page, t.review.pending)).toHaveCount(2);
  await shot(page, info, "vendor-services");

  await page.goto(`/${appLocale}/vendor/areas`);
  await page.getByLabel(t.areas.label).fill("Kolkata, Howrah");
  await page.getByRole("button", { name: t.areas.save }).click();
  await expect(page.getByText(t.areas.saved)).toBeVisible();
  await shot(page, info, "vendor-areas");

  await page.goto(`/${appLocale}/vendor/portfolio`);
  await page.getByLabel(t.portfolio.captionEn).fill("Marigold stage in Howrah");
  await page.locator("input[type=file]").setInputFiles({ name: "stage.jpg", mimeType: "image/jpeg", buffer: await photo(page) });
  // The browser makes the large photo smaller first, then sends it.
  await expect(page.getByText(t.portfolio.added)).toBeVisible({ timeout: 20_000 });
  const picture = page.getByRole("img", { name: "Marigold stage in Howrah" });
  await expect(picture).toBeVisible();
  await expect.poll(() => picture.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])).toEqual([1600, 1200]);
  await shot(page, info, "vendor-portfolio");
  const address = (await picture.getAttribute("src"))!;
  const visitor = await (await browser.newContext()).newPage();
  expect((await visitor.request.get(address)).status()).toBe(404);

  // The owner finds it in the list of what waits and answers everything.
  await owner.goto("/admin/vendors/waiting");
  await shot(owner, info, "admin-vendors-waiting");
  await owner.goto(vendorUrl);
  await shot(owner, info, "admin-vendor-review");
  const answer = async (button: string | RegExp, reason?: string) => {
    await owner.getByRole("button", { name: button }).click();
    const dialog = owner.getByRole("alertdialog");
    if (reason) await dialog.getByRole("textbox").fill(reason);
    await dialog.getByRole("button").last().click();
    await expect(dialog).toHaveCount(0);
  };
  await answer("Approve change");
  await answer(/^Reject: (Flowers|20)/, "Please include transport");
  await answer("Approve: Marigold stage in Howrah");
  await expect(owner.getByRole("button", { name: /^Take down/ })).toBeVisible();
  expect((await visitor.request.get(address)).status()).toBe(200);
  await visitor.context().close();
  await ownerContext.close();

  await page.goto(`/${appLocale}/vendor/services`);
  await expect(page.getByText("Please include transport")).toBeVisible();
  await expect(page.getByText(services.lighting)).toBeVisible();
  await page.goto(`/${appLocale}/vendor`);
  await expect(page.getByRole("link", { name: panel.addDocuments })).toBeVisible();
  await shot(page, info, "vendor-home");
  if (info.project.name.endsWith("-360")) {
    await page.getByRole("button", { name: bn ? "আরও" : "More", exact: true }).click();
    await expect(page.getByRole("dialog").getByRole("link", { name: panel.areas })).toBeVisible();
    await page.waitForTimeout(400); // the sheet slides in
    await page.screenshot({ path: `e2e/.screenshots/vendor-more-${info.project.name}.png` });
  }
});
