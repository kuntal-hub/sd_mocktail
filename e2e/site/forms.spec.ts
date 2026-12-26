import { randomInt } from "node:crypto";
import enquiry_bn from "../../messages/bn/enquiry.json";
import enquiry_en from "../../messages/en/enquiry.json";
import { ownAddress, signInOwner } from "../helpers/accounts";
import { type AppLocale, expect, test } from "../helpers/fixtures";
import { shot } from "../helpers/screens";

/** The two public forms: a real request arrives at the owner, robots are refused (PUB-11, PUB-14, PUB-20). */
const texts = (locale: AppLocale) => (locale === "bn" ? enquiry_bn : enquiry_en);
const phone = () => `98${randomInt(10_000_000, 99_999_999)}`;

test("a quick quote reaches the owner as an enquiry", async ({ page, gotoLocale, appLocale }, info) => {
  test.setTimeout(90_000);
  const t = texts(appLocale).quote;
  const name = `Mita ${info.project.name}`;
  await ownAddress(page);
  await gotoLocale("/quote?theme=royal&dishes=kosha");
  await expect(page.getByRole("region", { name: t.chosen })).toBeVisible();

  // Nothing filled in: every problem is named, nothing is sent.
  await page.getByRole("button", { name: t.send }).click();
  await expect(page.locator("#event-error")).toBeVisible();
  await expect(page.getByLabel(t.name)).toHaveAttribute("aria-invalid", "true");
  await shot(page, info, "site-quote-errors");

  await page.locator("fieldset").first().locator("label").first().click();
  await page.locator("#need-decoration").check();
  await page.getByLabel(t.guests).fill("350");
  await page.getByLabel(t.place).fill("Salt Lake, Kolkata");
  await page.getByLabel(t.name).fill(name);
  await page.getByLabel(t.phone).fill(phone());
  await page.waitForTimeout(2600); // a person needs at least this long (MIN_FILL_MS)
  await page.getByRole("button", { name: t.send }).click();
  await expect(page.getByRole("heading", { name: t.doneTitle })).toBeVisible();
  const number = /SD-ENQ-\d{4}-\d+/.exec((await page.locator("main").textContent()) ?? "")?.[0];
  expect(number).toBeTruthy();
  await shot(page, info, "site-quote-done");

  await signInOwner(page);
  await page.goto("/admin/enquiries");
  await page.getByRole("link", { name }).filter({ visible: true }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(name);
  for (const text of [number!, "Decoration", "Royal", "Mutton kosha", "350", appLocale === "bn" ? "Bengali" : "English"]) {
    await expect(page.getByText(text, { exact: false }).first()).toBeVisible();
  }
  await shot(page, info, "admin-enquiry");
});

test("a contact message reaches the owner", async ({ page, gotoLocale, appLocale }, info) => {
  test.setTimeout(90_000);
  const t = texts(appLocale).contact;
  const name = `Rahul ${info.project.name}`;
  await ownAddress(page);
  await gotoLocale("/contact");
  await page.getByLabel(t.name).fill(name);
  await page.getByLabel(t.phone).fill(phone());
  await page.getByLabel(t.message).fill("Do you serve Howrah in December?");
  await page.waitForTimeout(2600);
  await page.getByRole("button", { name: t.send }).click();
  await expect(page.getByRole("heading", { name: t.doneTitle })).toBeVisible();

  await signInOwner(page);
  await page.goto("/admin/enquiries?view=messages");
  const message = page.getByRole("listitem").filter({ hasText: name });
  await expect(message).toContainText("Howrah");
  await shot(page, info, "admin-messages");
  await message.getByRole("button", { name: "Mark as read" }).click();
  await expect(message.getByRole("button", { name: "Mark as new" })).toBeVisible();
});

test("robots are refused", async ({ page, gotoLocale, appLocale }, info) => {
  test.skip(!info.project.name.endsWith("1440"), "the same at every size");
  const { contact: t, errors } = texts(appLocale);
  await ownAddress(page);
  await gotoLocale("/contact");
  await page.getByLabel(t.name).fill("Robot");
  await page.getByLabel(t.phone).fill(phone());
  await page.getByLabel(t.message).fill("Buy links");
  await page.locator('input[name="website"]').evaluate((el: HTMLInputElement) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, "https://spam.example");
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.waitForTimeout(2600);
  await page.getByRole("button", { name: t.send }).click();
  await expect(page.getByText(errors.robot)).toBeVisible();
  await expect(page.getByRole("heading", { name: t.doneTitle })).toHaveCount(0);
});

test("a link to a service opens the form with it chosen", async ({ page, gotoLocale }, info) => {
  test.skip(!info.project.name.endsWith("1440"), "the same at every size");
  await gotoLocale("/quote?event=wedding&category=decoration");
  await expect(page.locator("#need-decoration")).toBeChecked();
  await expect(page.getByRole("radio", { checked: true })).toHaveValue("wedding");
});
