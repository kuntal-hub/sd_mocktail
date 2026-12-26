import { randomBytes } from "node:crypto";
import type { Page } from "@playwright/test";
import booking_bn from "../../messages/bn/booking.json";
import enquiry_bn from "../../messages/bn/enquiry.json";
import tasting_bn from "../../messages/bn/tasting.json";
import booking_en from "../../messages/en/booking.json";
import enquiry_en from "../../messages/en/enquiry.json";
import tasting_en from "../../messages/en/tasting.json";
import { ownAddress, registerCustomer, signInOwner } from "../helpers/accounts";
import { expect, test } from "../helpers/fixtures";
import { shot } from "../helpers/screens";

/** Next.js keeps earlier pages hidden in the document, so only what can be seen counts. */
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).filter({ visible: true });
const seen = (page: Page, text: string) => page.getByText(text, { exact: true }).filter({ visible: true }).first();
async function decide(page: Page, name: string) {
  await button(page, name).first().click();
  const box = page.getByRole("alertdialog");
  await box.getByRole("button", { name, exact: true }).click();
  await expect(box).toHaveCount(0);
}

/** §14.9 on screen: a customer asks for a tasting, the owner proposes a time with a charge, and the charge is paid. */
test("a food tasting from the request to the receipt", async ({ page, browser, appLocale }, info) => {
  test.setTimeout(180_000);
  page.setDefaultTimeout(20_000);
  const bn = appLocale === "bn";
  const [t, b, q] = bn ? [tasting_bn, booking_bn, enquiry_bn] : [tasting_en, booking_en, enquiry_en];
  const mark = randomBytes(3).toString("hex");

  // --- the customer has a request, and asks for a tasting from its page
  await ownAddress(page);
  await registerCustomer(page, appLocale);
  await page.goto(`/${appLocale}/quote?event=wedding&category=decoration`);
  await page.getByLabel(q.quote.guests).fill("100");
  await page.getByLabel(q.quote.place).fill(bn ? "হাওড়া" : "Howrah");
  await page.getByLabel(q.quote.name).fill("Ananya Test");
  await page.getByLabel(q.quote.phone).fill("98" + String(Math.floor(10_000_000 + Math.random() * 89_999_999)));
  await page.waitForTimeout(2600); // a person needs at least this long (MIN_FILL_MS)
  await page.getByRole("button", { name: q.quote.send }).click();
  await expect(page.getByRole("heading", { name: q.quote.doneTitle })).toBeVisible();
  await page.goto(`/${appLocale}/account/bookings`);
  await page.locator('main a[href*="/account/bookings/"]').filter({ visible: true }).first().click();
  await expect(page.getByRole("heading", { name: b.timeline })).toBeVisible();
  await page.getByRole("link", { name: t.open }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/account\/tastings\?booking=[a-f0-9]{24}$/);
  await expect(seen(page, t.charge.unknown)).toBeVisible();

  await button(page, t.form.send).click();
  await expect(page.locator('[aria-invalid="true"]').filter({ visible: true }).first()).toBeVisible(); // no day chosen yet
  await page.getByLabel(t.form.date, { exact: true }).click();
  await page.getByRole("gridcell").getByRole("button", { disabled: false }).nth(1).click();
  await expect(seen(page, t.day.free).or(seen(page, t.day.ask)).first()).toBeVisible();
  await page.getByLabel(t.form.time, { exact: true }).selectOption("11:00");
  await page.getByLabel(t.form.people).fill("3");
  await page.getByLabel(new RegExp(`^${t.form.note.replace("?", "\\?")}`)).fill(`${bn ? "শুধু নিরামিষ" : "Vegetarian only"} ${mark}`);
  await shot(page, info, "tasting-form");
  await button(page, t.form.send).click();
  await expect(seen(page, t.status.requested)).toBeVisible();

  // --- the owner proposes another time, with a charge
  const owner = await (await browser.newContext({ viewport: info.project.use.viewport })).newPage();
  owner.setDefaultTimeout(20_000);
  await ownAddress(owner);
  await signInOwner(owner);
  await owner.goto("/admin/bookings");
  await owner.getByRole("link", { name: "Food tastings", exact: true }).click();
  await expect(owner).toHaveURL(/\/admin\/bookings\/tastings$/);
  const card = owner.getByRole("listitem").filter({ hasText: mark });
  await expect(card.getByText("Waiting for you")).toBeVisible();
  await card.getByLabel("Time", { exact: true }).selectOption("17:00");
  await card.getByLabel("Charge", { exact: true }).fill("500");
  await expect(card.getByText(/they have to agree first/)).toBeVisible();
  if (!bn) await shot(owner, info, "admin-tasting-answer");
  await card.getByRole("button", { name: "Propose this" }).click();
  await expect(card.getByText("Waiting for the customer", { exact: true })).toBeVisible();

  // --- the customer agrees
  await page.reload();
  await expect(seen(page, t.status.proposed)).toBeVisible();
  await expect(page.getByText(/₹500/).filter({ visible: true }).first()).toBeVisible();
  await shot(page, info, "tasting-proposed");
  await decide(page, t.accept);
  await expect(seen(page, t.status.approved)).toBeVisible();

  // --- the money is received and has a receipt
  await owner.reload();
  await card.getByText("Record the charge", { exact: true }).click();
  await card.getByRole("combobox", { name: "How it was paid" }).click();
  await owner.getByRole("option", { name: "Cash", exact: true }).click();
  if (!bn) await shot(owner, info, "admin-tasting-charge");
  await card.getByRole("button", { name: "Record verified payment" }).click();
  await expect(card.getByText(/Paid\.$/)).toBeVisible();
  await card.locator('a[href^="/admin/bookings/"]').click();
  await expect(owner.getByText("Paid before a price was agreed.")).toBeVisible();
  if (!bn) await shot(owner, info, "admin-booking-tasting");
  await owner.goto("/admin/settings");
  await expect(owner.getByRole("group", { name: "Food tasting" })).toBeVisible();
  if (!bn) await shot(owner, info, "admin-settings-tasting");

  await page.reload();
  await expect(seen(page, t.cannotCancel)).toBeVisible();
  await expect(page.getByRole("link", { name: t.receipt, exact: true })).toBeVisible();
  await expect(button(page, t.cancel)).toHaveCount(0);
  await shot(page, info, "tasting-paid");
  await owner.context().close();
});
