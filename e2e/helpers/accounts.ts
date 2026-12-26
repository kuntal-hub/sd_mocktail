import { randomBytes, randomInt } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import auth_bn from "../../messages/bn/auth.json";
import ui_bn from "../../messages/bn/ui.json";
import auth_en from "../../messages/en/auth.json";
import ui_en from "../../messages/en/ui.json";
import type { AppLocale } from "./fixtures";
import { E2E_OWNER, OUTBOX_PORT } from "./server-config";

export const PASSWORD = "correct horse 42";
export const authText = (locale: AppLocale) => (locale === "bn" ? auth_bn : auth_en);
export const uniqueEmail = (label: string) => `${label}-${randomBytes(5).toString("hex")}@example.com`;

/** Every test comes from its own address, so the per-address limits do not mix tests together. */
export async function ownAddress(page: Page): Promise<void> {
  const part = () => randomInt(1, 254);
  await page.context().setExtraHTTPHeaders({ "x-forwarded-for": `10.${part()}.${part()}.${part()}` });
}

/** Opens a section of a panel by its name; on phones and tablets some of them stand behind "More". */
export async function openSection(page: Page, name: string): Promise<void> {
  const link = page.getByRole("link", { name, exact: true }).filter({ visible: true });
  const more = page.getByRole("button", { name: new RegExp(`^(${ui_en.more}|${ui_bn.more})$`) }).filter({ visible: true });
  await expect(link.or(more).first()).toBeVisible();
  if ((await link.count()) === 0) await more.click();
  await link.first().click();
}

/** All messages "sent" to an address so far (scripts/e2e-server.ts keeps them). */
async function mailsTo(email: string): Promise<string[]> {
  const res = await fetch(`http://127.0.0.1:${OUTBOX_PORT}/?to=${encodeURIComponent(email)}`);
  return (await res.json()) as string[];
}

/** The n-th code sent to this address (1 = first); messages without a code do not count. Waits for it to arrive. */
export async function emailedCode(email: string, nth = 1): Promise<string> {
  let code: string | undefined;
  await expect
    .poll(
      async () => {
        code = (await mailsTo(email)).flatMap((mail) => /^\d{6}$/m.exec(mail)?.[0] ?? [])[nth - 1];
        return code;
      },
      { message: `code number ${nth} for ${email}`, timeout: 15_000 },
    )
    .toBeTruthy();
  return code!;
}

/** Storing or checking a password is slow on purpose, and slower while many tests do it at once. */
export const SLOW_ON_PURPOSE = { timeout: 20_000 };

export async function registerCustomer(page: Page, locale: AppLocale, email = uniqueEmail("customer"), phone = "9830012345") {
  const t = authText(locale);
  await page.goto(`/${locale}/register`);
  await page.getByLabel(t.fields.name).fill("Ananya Test");
  await page.getByLabel(t.fields.email).fill(email);
  await page.getByLabel(t.fields.phone).fill(phone);
  await page.getByLabel(t.fields.password, { exact: true }).fill(PASSWORD);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: t.register.submit }).click();
  await expect(page).toHaveURL(new RegExp(`/${locale}/verify-email$`), SLOW_ON_PURPOSE);
  await page.getByLabel(t.fields.code).fill(await emailedCode(email));
  await page.getByRole("button", { name: t.verify.submit }).click();
  await expect(page).toHaveURL(new RegExp(`/${locale}/account$`), SLOW_ON_PURPOSE);
  return email;
}

export async function registerVendor(page: Page, locale: AppLocale, email = uniqueEmail("vendor")) {
  const t = authText(locale);
  await page.goto(`/${locale}/vendor-register`);
  await page.getByLabel(t.fields.businessName).fill("Test Flowers");
  await page.getByLabel(t.fields.contactPerson).fill("Bimal Test");
  await page.getByLabel(t.fields.email).fill(email);
  await page.getByLabel(t.fields.phone).fill("9830054321");
  await page.getByLabel(t.services["flower-decoration"]).check();
  await page.getByLabel(t.fields.areas).fill("Kolkata");
  await page.getByLabel(t.fields.password, { exact: true }).fill(PASSWORD);
  await page.getByRole("checkbox", { name: t.fields.consentLink }).check();
  await page.getByRole("button", { name: t.vendorRegister.submit }).click();
  await expect(page).toHaveURL(new RegExp(`/${locale}/verify-email$`), SLOW_ON_PURPOSE);
  await page.getByLabel(t.fields.code).fill(await emailedCode(email));
  await page.getByRole("button", { name: t.verify.submit }).click();
  await expect(page).toHaveURL(new RegExp(`/${locale}/vendor$`), SLOW_ON_PURPOSE);
  return email;
}

export async function signIn(page: Page, locale: AppLocale, email: string, password = PASSWORD, door = "login") {
  const t = authText(locale);
  await page.goto(`/${locale}/${door}`);
  await page.getByLabel(t.fields.email).fill(email);
  await page.getByLabel(t.fields.password, { exact: true }).fill(password);
  await page.getByRole("button", { name: t.login.submit, exact: true }).click();
}

export async function signInOwner(page: Page) {
  await page.goto("/admin/sign-in");
  await page.getByLabel("Email").fill(E2E_OWNER.email);
  await page.getByLabel("Password", { exact: true }).fill(E2E_OWNER.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/, SLOW_ON_PURPOSE);
}
