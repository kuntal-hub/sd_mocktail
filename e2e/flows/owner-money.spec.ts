import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { ownAddress, registerCustomer, signInOwner } from "../helpers/accounts";
import { expect, test } from "../helpers/fixtures";
import { shot } from "../helpers/screens";

/** Expenses, partners and backup, in the owner panel (EXP-02, EXP-03, PTR-01 to PTR-05, IMP-05). */
test.beforeEach(async ({ page, consoleErrors, appLocale }) => {
  test.skip(appLocale !== "en", "owner panel is English only");
  void consoleErrors;
  await ownAddress(page);
});

const unique = (name: string) => `${name} ${randomBytes(3).toString("hex")}`;
const seen = (page: Page, text: string | RegExp) => page.getByText(text).filter({ visible: true }).first();
const PDF = { name: "van-bill.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.7\n%%EOF") };

async function choose(page: Page, label: string, option: string) {
  await page.getByRole("combobox", { name: label }).filter({ visible: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

async function addPartner(page: Page, name: string) {
  await page.goto("/admin/partners/new");
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Partner since").click();
  await page.getByRole("gridcell").getByRole("button", { disabled: false }).first().click();
  await page.getByRole("button", { name: "Add partner" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}

/** The amount shown beside the name of a figure. */
const figure = (page: Page, name: string) =>
  page.locator("dl > div").filter({ visible: true }).filter({ hasText: name }).locator("dd").first();

test("an expense with its bill: saved, paid in parts, exported and voided", async ({ page, browser }, info) => {
  test.slow();
  await signInOwner(page);
  await page.goto("/admin/expenses/new");
  await page.getByRole("button", { name: "Save expense" }).click();
  await expect(page.getByLabel("What was it for?")).toHaveAttribute("aria-invalid", "true");
  await shot(page, info, "admin-expense-new-errors");

  const what = unique("Van hire");
  await choose(page, "Category", "Transport");
  await page.getByLabel("What was it for?").fill(what);
  await page.getByLabel("Whole amount").fill("12500");
  await page.getByRole("radio", { name: "Part paid" }).click();
  await page.getByLabel("Paid so far").fill("12500");
  await choose(page, "How it was paid", "UPI");
  await page.getByRole("button", { name: "Save expense" }).click();
  await expect(seen(page, "It must be less than the whole amount.")).toBeVisible();
  await page.getByLabel("Paid so far").fill("5000.50");
  await page.locator("input[type=file]").filter({ visible: true }).setInputFiles(PDF);
  await expect(page.getByText("van-bill.pdf is ready")).toBeVisible();
  await shot(page, info, "admin-expense-new");
  await page.getByRole("button", { name: "Save expense" }).click();

  await expect(page.getByRole("heading", { level: 1, name: what })).toBeVisible();
  await expect(seen(page, /SD-EX-\d{4}-\d{4}/)).toBeVisible();
  await expect(figure(page, "Still to pay")).toHaveText("₹7,499.50");
  await shot(page, info, "admin-expense");

  const bill = (await page.getByRole("link", { name: /Open the bill/ }).getAttribute("href"))!;
  expect((await page.request.get(bill)).status()).toBe(200);
  const other = await browser.newContext();
  const customer = await other.newPage();
  await ownAddress(customer);
  await registerCustomer(customer, "en");
  expect((await customer.request.get(bill)).status()).toBe(404);
  for (const address of ["/api/export/expenses", "/api/export/partner-ledger", "/api/export/backup"]) {
    expect((await customer.request.get(address)).status(), address).toBe(404);
  }
  for (const address of ["/admin/expenses", "/admin/partners", "/admin/backup"]) {
    await customer.goto(address);
    await expect(customer.getByRole("heading", { level: 1, name: /Expenses|Partners|Backup/ })).toHaveCount(0);
  }
  await other.close();

  await page.getByLabel("Amount paid").fill("7499.50");
  await choose(page, "How it was paid", "Cash");
  await page.getByRole("button", { name: "Save payment" }).click();
  await expect(page.getByRole("button", { name: "Save payment" })).toHaveCount(0);
  await expect(figure(page, "Still to pay")).toHaveText("₹0");

  await page.goto("/admin/expenses?category=transport");
  await expect(page.getByRole("link", { name: new RegExp(what) }).filter({ visible: true })).toBeVisible();
  await page.getByText("By category", { exact: true }).click();
  await shot(page, info, "admin-expenses");
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Export CSV" }).click()]);
  expect(file.suggestedFilename()).toMatch(/^expenses-\d{4}-\d{2}-\d{2}\.csv$/);
  expect(await readFile(await file.path(), "utf8")).toContain(`${what},,12500.00,12500.00,0.00`);

  await page.getByRole("link", { name: new RegExp(what) }).filter({ visible: true }).click();
  await page.getByRole("button", { name: "Void expense" }).click();
  await page.getByRole("alertdialog").getByRole("textbox").fill("Entered twice");
  await page.getByRole("alertdialog").getByRole("button", { name: "Void expense" }).click();
  await expect(seen(page, "Reason: Entered twice")).toBeVisible();
  await shot(page, info, "admin-expense-void");
  await page.goto("/admin/expenses");
  await expect(page.getByRole("link", { name: new RegExp(what) })).toHaveCount(0);
  await page.goto("/admin/expenses?view=void");
  await expect(page.getByRole("link", { name: new RegExp(what) }).filter({ visible: true })).toBeVisible();
});

test("a partner: contribution, an expense paid personally, settlement and history", async ({ page }, info) => {
  test.slow();
  await signInOwner(page);
  const name = unique("Ravi");
  await addPartner(page, name);
  await shot(page, info, "admin-partner-empty");

  await page.getByLabel("Amount", { exact: true }).fill("50000");
  await choose(page, "How it was paid", "Bank transfer");
  await page.getByRole("button", { name: "Save contribution" }).click();
  await expect(figure(page, "Balance")).toHaveText("₹50,000");

  await page.goto("/admin/expenses/new");
  await choose(page, "Category", "Marketing");
  await page.getByLabel("What was it for?").fill(unique("Banner"));
  await page.getByLabel("Whole amount").fill("2000");
  await choose(page, "Paid by", name);
  await choose(page, "How it was paid", "Cash");
  await page.getByRole("button", { name: "Save expense" }).click();
  await page.getByRole("link", { name }).filter({ visible: true }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await expect(figure(page, "Balance")).toHaveText("₹52,000");
  await expect(figure(page, "Contributed")).toHaveText("₹50,000");
  await page.getByRole("button", { name: 'What is "Balance"?' }).filter({ visible: true }).click();
  await expect(page.getByText(/Below zero, the partner owes it/)).toBeVisible();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: /^Void: Contribution/ }).filter({ visible: true }).click();
  await page.getByRole("alertdialog").getByRole("textbox").fill("Transfer bounced");
  await page.getByRole("alertdialog").getByRole("button", { name: "Void entry" }).click();
  await expect(figure(page, "Balance")).toHaveText("₹2,000");
  await shot(page, info, "admin-partner");

  await expect(page.getByText(`The business pays ${name} ₹2,000.`)).toBeVisible();
  const settle = page.locator("form").filter({ has: page.getByRole("button", { name: "Record this settlement" }), visible: true });
  await settle.getByRole("combobox", { name: "How it was paid" }).click();
  await page.getByRole("option", { name: "Cash" }).click();
  await settle.getByRole("button", { name: "Record this settlement" }).click();
  await expect(figure(page, "Balance")).toHaveText("₹0");
  await expect(figure(page, "Settled")).toHaveText("₹2,000");
  await expect(seen(page, "Nothing is owed either way")).toBeVisible();

  await page.goto("/admin/partners");
  await expect(page.getByRole("button", { name: /distribut|share out/i })).toHaveCount(0);
  await shot(page, info, "admin-partners");
});

test("profit shares must be exactly 100%", async ({ page }, info) => {
  test.slow();
  await signInOwner(page);
  const [a, b] = [unique("Asha"), unique("Bimal")];
  await addPartner(page, a);
  await addPartner(page, b);
  await page.goto("/admin/partners/shares");
  // The widths run side by side on one database, and each day can have one agreement.
  const day = { "en-360": 10, "en-768": 11, "en-1440": 12 }[info.project.name]!;
  await page.getByLabel("In force from").click();
  await page.getByRole("gridcell").filter({ hasText: new RegExp(`^${day}$`) }).getByRole("button").click();
  await page.getByLabel(a).fill("60");
  await page.getByLabel(b).fill("39.99");
  await expect(page.locator("#shares-total")).toContainText("99.99%");
  await page.getByRole("button", { name: "Save agreement" }).click();
  await expect(page.getByText("The shares must add up to exactly 100%.", { exact: true })).toBeVisible();
  await shot(page, info, "admin-shares-error");
  await page.getByLabel(b).fill("40");
  await page.getByRole("button", { name: "Save agreement" }).click();
  await expect(page.getByText("Agreement saved.")).toBeVisible();
  const saved = page.getByRole("listitem").filter({ has: page.getByRole("heading", { level: 3 }) }).filter({ hasText: a });
  await expect(saved).toContainText("60%");
  await shot(page, info, "admin-shares");
  await saved.getByRole("button", { name: /^Void the agreement/ }).click();
  await page.getByRole("alertdialog").getByRole("textbox").fill("Test");
  await page.getByRole("alertdialog").getByRole("button", { name: "Void agreement" }).click();
  await expect(saved).toContainText("Reason: Test");
});

test("backup and lists are downloaded", async ({ page }, info) => {
  await signInOwner(page);
  await page.goto("/admin/backup");
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "Download backup" }).click(),
  ]);
  expect(file.suggestedFilename()).toMatch(/^backup-\d{4}-\d{2}-\d{2}\.jsonl$/);
  const text = await readFile(await file.path(), "utf8");
  expect(text).toContain('"format":"sd-mocktail-backup"');
  expect(text.trimEnd().split("\n").at(-1)).toContain('"end":true');
  expect(text).not.toMatch(/"(password|secret|token|backupCodes)"/);
  const [csv] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "Download Customers as CSV" }).click(),
  ]);
  expect(csv.suggestedFilename()).toMatch(/^customers-/);
  await page.reload();
  await expect(seen(page, /Last downloaded on/)).toBeVisible();
  await shot(page, info, "admin-backup");
});
