import { randomBytes } from "node:crypto";
import type { Page } from "@playwright/test";
import account_bn from "../../messages/bn/account.json";
import panel_bn from "../../messages/bn/panel.json";
import vendor_bn from "../../messages/bn/vendor.json";
import account_en from "../../messages/en/account.json";
import panel_en from "../../messages/en/panel.json";
import vendor_en from "../../messages/en/vendor.json";
import { authText, ownAddress, registerCustomer, registerVendor, signIn, signInOwner } from "../helpers/accounts";
import { expect, test } from "../helpers/fixtures";
import { shot } from "../helpers/screens";

const PDF = { name: "trade-licence.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.7\n%%EOF") };

/** Next.js keeps earlier pages hidden in the document, so only what can be seen counts. */
const statusPill = (page: Page) => page.locator("[data-slot=status-pill]").filter({ visible: true });

test.beforeEach(async ({ page, consoleErrors }) => {
  void consoleErrors;
  await ownAddress(page);
});

test("a vendor is approved, uploads a document and only the owner can open it", async ({ page, appLocale, browser }, info) => {
  test.slow(); // three people, 17 s on its own: too long for the usual limit when tests run side by side
  const t = (appLocale === "bn" ? vendor_bn : vendor_en).documents;
  const account = appLocale === "bn" ? account_bn : account_en;
  const panel = appLocale === "bn" ? panel_bn : panel_en;
  const auth = authText(appLocale);
  const email = await registerVendor(page, appLocale);

  const ownerContext = await browser.newContext();
  const owner = await ownerContext.newPage();
  await ownAddress(owner);
  await signInOwner(owner);
  await owner.goto(`/admin/vendors?status=pending&q=${encodeURIComponent(email)}`);
  await owner.getByRole("link", { name: "Test Flowers" }).filter({ visible: true }).click();
  await owner.getByRole("button", { name: "Approve", exact: true }).click();
  await owner.getByRole("alertdialog").getByRole("button", { name: "Approve" }).click();
  await expect(statusPill(owner)).toHaveText("Approved");

  await page.reload();
  await expect(page.getByRole("link", { name: panel.vendor.addDocuments })).toBeVisible();
  await page.goto(`/${appLocale}/vendor/documents`);
  await expect(page.getByText(t.empty)).toBeVisible();

  const choose = async (kind: string) => {
    await page.getByRole("combobox", { name: t.kind }).click();
    await page.getByRole("option", { name: kind }).click();
  };
  // A web page renamed to .pdf is refused by its content, whatever it calls itself.
  await choose(t.kinds.other);
  await page.locator("input[type=file]").setInputFiles({ ...PDF, buffer: Buffer.from("<script>alert(1)</script>") });
  await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toBeVisible();
  await expect(page.getByText(t.empty)).toBeVisible();

  await choose(t.kinds.tradeLicence);
  await page.locator("input[type=file]").setInputFiles(PDF);
  await expect(page.getByText(t.added)).toBeVisible();
  await expect(page.getByText(PDF.name)).toBeVisible();
  await shot(page, info, "vendor-documents");
  const file = (await page.getByRole("link", { name: PDF.name }).getAttribute("href"))!;

  // The vendor and the owner get the file; a customer and a stranger do not.
  expect((await page.request.get(file)).status()).toBe(200);
  await owner.reload();
  await expect(owner.getByRole("link", { name: /Open Trade licence/ })).toHaveAttribute("href", file);
  const opened = await owner.request.get(file);
  expect(await opened.text()).toContain("%PDF-1.7");
  await shot(owner, info, "admin-vendor");
  const other = await browser.newContext();
  const stranger = await other.newPage();
  await ownAddress(stranger);
  expect((await stranger.request.get(file)).status()).toBe(401);
  await registerCustomer(stranger, appLocale);
  expect((await stranger.request.get(file)).status()).toBe(404);
  await other.close();

  await page.goto(`/${appLocale}/vendor/profile`);
  await page.getByLabel(auth.fields.contactPerson).fill("Bimal Roy");
  await page.getByRole("button", { name: account.save, exact: true }).click();
  await expect(page.getByText(account.saved)).toBeVisible();
  await shot(page, info, "vendor-profile");

  // Suspending closes the panel at once, and the vendor reads why.
  await owner.getByRole("button", { name: "Suspend" }).click();
  await owner.getByRole("alertdialog").getByRole("textbox").fill("Licence has run out");
  await owner.getByRole("alertdialog").getByRole("button", { name: "Suspend" }).click();
  await expect(statusPill(owner)).toHaveText("Suspended");
  await ownerContext.close();
  expect((await page.request.get(file)).status()).toBe(404);
  await page.goto(`/${appLocale}/vendor`);
  await expect(page.getByText("Licence has run out")).toBeVisible();
  await expect(page.getByRole("navigation", { name: panel.sections })).toHaveCount(0);
});

test("the owner adds, finds, changes and blocks a customer", async ({ page, appLocale, browser }, info) => {
  test.skip(appLocale !== "en", "owner panel is English only");
  test.slow(); // two people, 12 s on its own
  const visitorContext = await browser.newContext();
  const visitor = await visitorContext.newPage();
  await ownAddress(visitor);
  const email = await registerCustomer(visitor, "en");

  await signInOwner(page);
  await page.goto("/admin/customers/new");
  const name = `Rina ${randomBytes(3).toString("hex")}`;
  await page.getByRole("button", { name: "Add customer" }).click();
  await expect(page.getByLabel("Name", { exact: true })).toHaveAttribute("aria-invalid", "true");
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Mobile number").fill("9830011111");
  await page.getByLabel("Your notes").fill("Prefers calls after six");
  await page.getByRole("button", { name: "Add customer" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();

  await page.goto("/admin/customers");
  await shot(page, info, "admin-customers");
  await page.getByRole("searchbox").fill(email);
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page).toHaveURL(/q=/);
  await page.getByRole("link", { name: "Ananya Test" }).filter({ visible: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Ananya Test" })).toBeVisible();
  await expect(page.locator("input[name=email]").filter({ visible: true })).toHaveValue(email);

  await page.getByRole("button", { name: "Block", exact: true }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Block" }).click();
  await expect(page.getByRole("alertdialog").getByRole("textbox"), "a reason is needed").toHaveAttribute("aria-invalid", "true");
  await page.getByRole("alertdialog").getByRole("textbox").fill("Test reason");
  await page.getByRole("alertdialog").getByRole("button", { name: "Block" }).click();
  await expect(page.getByText(/Blocked since/)).toBeVisible();
  await expect(page.getByText("They cannot sign in while they are blocked.")).toBeVisible();
  await shot(page, info, "admin-customer");

  await visitor.goto("/en/account");
  await expect(visitor, "signed out at once").toHaveURL(/\/en\/login/);
  await signIn(visitor, "en", email);
  await expect(visitor.getByText(authText("en").errors.blocked)).toBeVisible();
  await visitorContext.close();

  await page.getByRole("button", { name: "Remove personal details" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Remove personal details" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Deleted customer" })).toBeVisible();
  await page.goto(`/admin/customers?q=${encodeURIComponent(email)}`);
  await expect(page.getByRole("heading", { name: /Nobody found/ })).toBeVisible();
});

test("the vendor list and the form for a new vendor", async ({ page, appLocale }, info) => {
  test.skip(appLocale !== "en", "owner panel is English only");
  await signInOwner(page);
  await page.goto("/admin/vendors");
  await shot(page, info, "admin-vendors");
  await page.goto("/admin/vendors/new");
  await shot(page, info, "admin-vendor-new");
});
