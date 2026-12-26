import { randomBytes } from "node:crypto";
import type { Page } from "@playwright/test";
import auth_bn from "../../messages/bn/auth.json";
import compare_bn from "../../messages/bn/compare.json";
import enquiry_bn from "../../messages/bn/enquiry.json";
import auth_en from "../../messages/en/auth.json";
import compare_en from "../../messages/en/compare.json";
import enquiry_en from "../../messages/en/enquiry.json";
import { ownAddress, registerCustomer, signInOwner } from "../helpers/accounts";
import { basics, wizard } from "../helpers/event";
import { expect, test } from "../helpers/fixtures";
import { shot } from "../helpers/screens";

/** §14.10 on screen: the owner puts vendors on the website, a customer compares them and says who they would like. */
async function addVendor(owner: Page, name: string, price: string) {
  await owner.goto("/admin/vendors/new");
  await owner.getByLabel("Business name").fill(name);
  await owner.getByLabel("Contact person").fill("Bimal Test");
  await owner.getByLabel("Mobile number").fill("9830054321");
  await owner.getByLabel(auth_en.services["makeup-styling"]).check();
  await owner.getByRole("button", { name: "Add vendor", exact: true }).click();
  await expect(owner).toHaveURL(/\/admin\/vendors\/[a-f0-9]{24}$/, { timeout: 20_000 });
  await owner.getByLabel("Show on the website").check();
  await owner.getByLabel(/^A few words about them in English/).fill("Bridal make-up at your home, with a trial before the day.");
  if (price) await owner.getByRole("group", { name: "Prices from" }).getByRole("textbox").fill(price);
  await owner.getByRole("button", { name: "Save", exact: true }).click();
  // The page before stays in the document, hidden, with its own "Saved.".
  await expect(owner.getByText("Saved.", { exact: true }).filter({ visible: true })).toBeVisible();
}

test("vendors side by side, and a wish that reaches the owner", async ({ page, browser, appLocale }, info) => {
  test.setTimeout(180_000);
  page.setDefaultTimeout(20_000);
  const bn = appLocale === "bn";
  const [c, a, q] = bn ? [compare_bn, auth_bn, enquiry_bn] : [compare_en, auth_en, enquiry_en];
  const mark = randomBytes(3).toString("hex");
  const names = ["Asha", "Bina", "Chitra"].map((n) => `${n} Bridal ${mark}`);
  const wide = info.project.use.viewport!.width >= 768;

  const owner = await (await browser.newContext({ viewport: info.project.use.viewport })).newPage();
  owner.setDefaultTimeout(20_000);
  await ownAddress(owner);
  await signInOwner(owner);
  await addVendor(owner, names[0]!, "8000");
  if (!bn) await shot(owner, info, "admin-vendor-website");
  await addVendor(owner, names[1]!, "");
  await addVendor(owner, names[2]!, "12500");
  await owner.goto("/admin/vendors/featured");
  await owner.getByRole("button", { name: `Feature ${names[2]!}` }).click();
  await expect(owner.getByRole("button", { name: `Stop featuring ${names[2]!}` })).toBeVisible();
  if (!bn) await shot(owner, info, "admin-featured");

  // --- a visitor
  await ownAddress(page);
  await page.goto(`/${appLocale}/compare`);
  await page.getByRole("link", { name: a.services["makeup-styling"], exact: true }).click();
  await expect(page).toHaveURL(/service=makeup-styling/);
  const card = (name: string) => page.getByRole("listitem").filter({ has: page.getByRole("heading", { name }) });
  await expect(card(names[2]!).getByText(c.featured)).toBeVisible();
  await expect(card(names[1]!).locator('[data-status="ON_REQUEST"]')).toBeVisible();
  for (const name of names.slice(0, 2)) {
    await page.getByRole("button", { name: c.addName.replace("{name}", name) }).click();
    await expect(page.getByRole("columnheader", { name })).toBeVisible();
  }
  await page.getByRole("button", { name: c.addName.replace("{name}", names[2]!) }).click();
  if (wide) await expect(page.getByRole("columnheader", { name: names[2]! })).toBeVisible();
  else await expect(card(names[2]!).getByRole("status")).toHaveText(c.full.replace("{count}", "2"));
  await expect(page.getByRole("cell", { name: /8,000/ })).toBeVisible();
  await expect(page.getByText("9830054321")).toHaveCount(0);
  await shot(page, info, "compare");
  await page.getByRole("cell").getByRole("link", { name: new RegExp(`${names[0]!}$`) }).click();
  await expect(page).toHaveURL(/\/quote\?category=makeup-styling&vendor=/);
  await expect(page.getByRole("region", { name: q.quote.chosen }).getByText(names[0]!)).toBeVisible();

  // --- a customer, for their own event
  await registerCustomer(page, appLocale);
  await page.goto(`/${appLocale}/build/event`);
  await basics(page, appLocale, "120");
  await expect(page).toHaveURL(/\/build\/event\/[a-f0-9]{24}$/, { timeout: 20_000 });
  await expect(page.getByText(wizard(page, appLocale).b.t.save.saved, { exact: false }).filter({ visible: true }).first()).toBeVisible();
  const eventId = page.url().split("/").at(-1)!;
  await page.goto(`/${appLocale}/account/events/${eventId}`);
  await expect(page.getByText(c.wishes.none)).toBeVisible();
  await page.getByRole("link", { name: c.wishes.compare }).click();
  await page.getByRole("link", { name: a.services["makeup-styling"], exact: true }).click();
  await page.getByRole("button", { name: c.addName.replace("{name}", names[1]!) }).click();
  await page.getByRole("cell").getByRole("button", { name: c.wish }).click();
  await expect(page.getByText(c.wished)).toBeVisible();
  await shot(page, info, "compare-for-event");
  await page.getByRole("link", { name: c.backToEvent }).click();
  await expect(page).toHaveURL(new RegExp(`/account/events/${eventId}$`)); // the names stand on the page before as well
  await expect(page.getByText(names[1]!).filter({ visible: true })).toBeVisible();
  await shot(page, info, "event-wishes");
  await owner.context().close();
});