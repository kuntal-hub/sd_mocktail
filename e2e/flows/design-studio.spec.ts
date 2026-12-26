import { randomBytes } from "node:crypto";
import type { Page } from "@playwright/test";
import site_bn from "../../messages/bn/site.json";
import studio_bn from "../../messages/bn/studio.json";
import site_en from "../../messages/en/site.json";
import studio_en from "../../messages/en/studio.json";
import { ownAddress, registerCustomer, signIn, signInOwner } from "../helpers/accounts";
import { basics, wizard } from "../helpers/event";
import { expect, test } from "../helpers/fixtures";
import { shot } from "../helpers/screens";

/** Next.js keeps earlier pages hidden in the document, so only what can be seen counts. */
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).filter({ visible: true });

/** §14.1 without a key, as this server runs: the planner, with the same steps and not a word about AI (AI-06). */
test("a look from the planner goes into a new plan", async ({ page, appLocale }, info) => {
  test.setTimeout(150_000);
  page.setDefaultTimeout(20_000);
  const [t, s] = appLocale === "bn" ? [studio_bn, site_bn] : [studio_en, site_en];
  const mark = randomBytes(3).toString("hex");
  await ownAddress(page);
  const noAi = async () => expect(await page.locator("body").innerText()).not.toMatch(/\bAI\b|artificial|machine|Gemini|কৃত্রিম|যন্ত্র/i);

  const email = await registerCustomer(page, appLocale);
  await page.goto(`/${appLocale}/themes/royal`);
  await page.getByRole("link", { name: s.themes.mix }).click();
  await expect(page).toHaveURL(/\/account\/design-studio\?theme=royal$/);
  await expect(page.getByRole("heading", { name: t.planner.title })).toBeVisible();
  const themes = page.getByRole("radiogroup", { name: t.theme, exact: true });
  await expect(themes.getByRole("radio").nth(1)).toBeChecked(); // Royal is the second of the six
  await noAi();

  // Colours of another theme, one part from another theme, one left for later.
  await page.getByRole("radiogroup", { name: t.planner.colours, exact: true }).getByRole("radio").first().click();
  const stage = page.locator("details").filter({ has: page.locator("summary", { hasText: new RegExp(`^${t.areas.stage}`) }) });
  await stage.locator("summary").click();
  await stage.getByRole("radio").first().click();
  await shot(page, info, "studio-planner");
  await button(page, t.planner.make).click();

  await expect(page.getByLabel(t.look.name, { exact: true })).toBeVisible();
  await expect(page.getByLabel(new RegExp(`^${t.areas.stage}`))).not.toHaveValue("");
  await page.getByLabel(t.look.name, { exact: true }).fill(`Evening ${mark}`);
  await page.getByRole("combobox", { name: new RegExp(`^${t.look.findService}`) }).click();
  await page.getByRole("option").first().click();
  await noAi();
  await button(page, t.look.save).click();
  await expect(page).toHaveURL(/\/account\/design-studio\/[a-f0-9]{24}$/);
  await expect(page.getByRole("heading", { level: 1, name: `Evening ${mark}` })).toBeVisible();
  await expect(page.getByText(t.look.inspiration, { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(page.locator("main figure, main button").filter({ has: page.locator("img"), visible: true }).first()).toBeVisible(); // pictures arrive after the page
  await shot(page, info, "studio-look");
  const lookUrl = page.url();

  // It is with the saved things, and only there for its own customer.
  await page.goto(`/${appLocale}/account/saved`);
  await page.getByRole("link", { name: t.openNamed.replace("{name}", `Evening ${mark}`) }).filter({ visible: true }).click();
  await expect(page).toHaveURL(lookUrl);
  await page.getByRole("link", { name: t.look.use }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/build\/event\?concept=[a-f0-9]{24}$/);
  await basics(page, appLocale, "120");
  await expect(page).toHaveURL(/\/build\/event\/[a-f0-9]{24}$/);
  await expect(page.getByText(wizard(page, appLocale).b.t.save.saved, { exact: false }).filter({ visible: true }).first()).toBeVisible();
  await page.goto(`/${appLocale}/account/events/${page.url().split("/").at(-1)!}`);
  await expect(page.locator("textarea[name=notes]").filter({ visible: true })).toHaveValue(new RegExp(`Evening ${mark}[^]*${t.areas.stage}: `));

  await page.context().clearCookies();
  await registerCustomer(page, appLocale);
  const other = await page.goto(lookUrl);
  expect(other?.status() === 404 || (await page.getByText(mark).count()) === 0).toBe(true);
  await page.context().clearCookies();
  await signIn(page, appLocale, email);
  await expect(page).toHaveURL(/\/account$/);
  await page.goto(lookUrl);
  await button(page, t.look.remove).click();
  await page.getByRole("alertdialog").getByRole("button", { name: t.look.remove, exact: true }).click();
  await expect(page).toHaveURL(/\/account\/design-studio$/);
  await expect(page.getByText(mark).filter({ visible: true })).toHaveCount(0);
});

test("the owner sets how many ideas may be asked for", async ({ page, appLocale }, info) => {
  test.skip(appLocale === "bn", "the owner's panel is in English");
  await ownAddress(page);
  await signInOwner(page);
  await page.goto("/admin/settings");
  const group = page.getByRole("group", { name: "Ideas from AI in the design studio" });
  await expect(group.getByText(/No AI service is set up/)).toBeVisible();
  await expect(group.getByLabel("Ideas for one customer in a day")).toHaveValue("5");
  await shot(page, info, "admin-settings-ideas");
});
