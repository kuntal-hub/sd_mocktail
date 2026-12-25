import { readFile } from "node:fs/promises";
import type { Page, TestInfo } from "@playwright/test";
import designs_bn from "../../messages/bn/designs.json";
import panel_bn from "../../messages/bn/panel.json";
import share_bn from "../../messages/bn/share.json";
import designs_en from "../../messages/en/designs.json";
import panel_en from "../../messages/en/panel.json";
import share_en from "../../messages/en/share.json";
import { ownAddress, registerCustomer } from "../helpers/accounts";
import { expect, type AppLocale, test } from "../helpers/fixtures";
import { shot } from "../helpers/screens";

const words = (locale: AppLocale) =>
  locale === "bn"
    ? { t: designs_bn, s: share_bn, p: panel_bn }
    : { t: designs_en, s: share_en, p: panel_en };
const put = (text: string, values: Record<string, string | number>) =>
  Object.entries(values).reduce((out, [key, value]) => out.replace(`{${key}}`, String(value)), text);
/** Next.js keeps earlier pages hidden in the document, so only what can be seen counts. */
const SEEN = { visible: true };

/** Two people on a green ground, drawn by the browser itself. */
async function photo(page: Page): Promise<Buffer> {
  const data = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1800;
    canvas.height = 2400;
    const c = canvas.getContext("2d")!;
    c.fillStyle = "#5b7f6b";
    c.fillRect(0, 0, 1800, 2400);
    for (const [x, colour] of [[620, "#8e1b2a"], [1180, "#f0e6d2"]] as const) {
      c.fillStyle = colour;
      c.fillRect(x - 260, 1200, 520, 1200);
      c.fillStyle = "#c98f63";
      c.beginPath();
      c.arc(x, 950, 230, 0, Math.PI * 2);
      c.fill();
    }
    return canvas.toDataURL("image/jpeg", 0.9).split(",")[1]!;
  });
  return Buffer.from(data, "base64");
}

/** Presses "Save as picture" and checks that a full-size PNG arrives; kept beside the screenshots to be looked at. */
async function savePicture(page: Page, info: TestInfo, name: string, button: string) {
  const arrives = page.waitForEvent("download");
  await page.getByRole("button", { name: button }).filter(SEEN).click();
  const path = `e2e/.screenshots/${name}-${info.project.name}.png`;
  await (await arrives).saveAs(path);
  const png = await readFile(path);
  expect(png.subarray(1, 4).toString()).toBe("PNG");
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([2160, 3054]);
  expect(png.length, "more than an empty sheet").toBeGreaterThan(60_000);
}

const field = (page: Page, name: string, nth = 0) => page.getByRole("textbox", { name, exact: true }).filter(SEEN).nth(nth);

test("a customer makes, saves, prints and shares a menu card", async ({ page, gotoLocale, appLocale, browser }, info) => {
  test.slow();
  const { t, s, p } = words(appLocale);
  const phone = info.project.name.endsWith("-360") || info.project.name.endsWith("-768");
  await ownAddress(page);
  await gotoLocale("/register");
  await registerCustomer(page, appLocale);
  await page.getByRole("link", { name: p.account.designs, exact: true }).filter(SEEN).click();
  await expect(page.getByText(t.emptyTitle)).toBeVisible();
  await shot(page, info, "designs-empty");
  await page.getByRole("link", { name: t.newMenu }).click();
  await expect(page.getByRole("heading", { level: 1, name: t.menuTitle })).toBeVisible();

  // Both languages, so every word can be seen joined correctly.
  await page.getByRole("radio", { name: t.languages.both, exact: true }).click();
  await page.getByText(t.templates.thala.name, { exact: true }).click();
  const bnField = (label: string) => put(t.inBengali, { label });
  const enField = (label: string) => put(t.inEnglish, { label });
  await field(page, bnField(t.fields.names)).fill("লক্ষ্মী ও স্নিগ্ধা");
  await field(page, enField(t.fields.names)).fill("Lakshmi and Snigdha");
  await field(page, bnField(t.fields.message)).fill("শ্রী শ্রী প্রজাপতয়ে নমঃ। বর্দ্ধমানের রন্ধনশিল্প, মন্ত্রমুগ্ধ করা স্বাদ।");
  const dishes = [
    ["ডাবের জল\nআম পোড়ার শরবত", "Green coconut water\nRoasted mango sherbet"],
    ["বাসন্তী পোলাও\nছানার ডালনা\nভেটকি পাতুরি\nকষা মাংস", "Basanti pulao\nChhanar dalna\nBhetki paturi\nKosha mangsho"],
    ["মিষ্টি দই\nনলেন গুড়ের রসগোল্লা", "Mishti doi\nRosogolla with nolen gur"],
  ];
  for (const [i, [bn, en]] of dishes.entries()) {
    await field(page, bnField(t.dishes), i).fill(bn!);
    await field(page, enField(t.dishes), i).fill(en!);
  }
  await page.getByRole("button", { name: put(t.moveUp, { number: 3 }) }).click();
  await expect(field(page, bnField(t.dishes), 1)).toHaveValue(dishes[2]![0]!);
  await page.getByRole("button", { name: put(t.moveUp, { number: 3 }) }).click();
  await page.getByRole("button", { name: t.addCourse }).click();
  await page.getByRole("button", { name: put(t.removeCourse, { number: 4 }) }).click();
  await expect(page.getByText(t.unsaved)).toBeVisible();
  await shot(page, info, "designs-menu-editor");
  await expect(page.getByText(t.saveFirst)).toHaveCount(2);

  await page.getByRole("button", { name: t.save, exact: true }).click();
  await expect(page).toHaveURL(/\/account\/designs\/menu-cards\/[0-9a-f]{24}$/);
  await expect(page.getByText(put(t.saved, { date: "" }).trim()).filter(SEEN)).toBeVisible();
  if (phone) await page.getByRole("radio", { name: t.preview, exact: true }).click();
  const preview = page.getByRole("region", { name: t.previewLabel });
  await expect(preview.getByText("লক্ষ্মী ও স্নিগ্ধা")).toBeVisible();
  await expect(preview.getByText("Basanti pulao")).toBeVisible();
  await expect(page.getByText(t.tooMuch)).toHaveCount(0);
  await shot(page, info, "designs-menu-saved");
  await savePicture(page, info, "designs-menu-picture", t.savePicture);
  await expect(page.getByText(t.pictureDone)).toBeVisible();

  // Print: one page of paper, with nothing but the card on it.
  const opens = page.context().waitForEvent("page");
  await page.getByRole("link", { name: t.openPrint }).click();
  const paper = await opens;
  await expect(paper.getByText("Basanti pulao")).toBeVisible();
  await expect(paper).toHaveURL(/\/print\/menu-card\/[0-9a-f]{24}$/);
  await shot(paper, info, "designs-print-menu");
  const pdf = await paper.pdf({ path: `e2e/.screenshots/designs-print-menu-${info.project.name}.pdf`, preferCSSPageSize: true, printBackground: true });
  expect(pdf.toString("latin1").match(/\/Type\s*\/Page\b/g), "one page").toHaveLength(1);
  const printUrl = paper.url();
  await paper.close();

  // Share: the address appears once; a visitor sees the card and is counted once, by looking and not by loading.
  await page.getByRole("button", { name: s.create }).click();
  const url = await page.getByRole("textbox", { name: s.link }).inputValue();
  expect(url).toMatch(new RegExp(`/${appLocale}/r/[A-Za-z0-9_-]{43}$`));
  const whatsapp = await page.getByRole("link", { name: s.whatsapp }).getAttribute("href");
  expect(decodeURIComponent(whatsapp!)).toContain(url);
  await shot(page, info, "designs-menu-shared");
  const path = new URL(url).pathname;
  const visitor = await (await browser.newContext({ viewport: page.viewportSize()! })).newPage();
  await ownAddress(visitor);
  await visitor.request.get(path);
  await visitor.goto(path);
  await expect(visitor.getByText("Basanti pulao")).toBeVisible();
  await shot(visitor, info, "share-menu");
  await visitor.reload();
  await savePicture(visitor, info, "share-menu-picture", t.savePicture);
  expect((await visitor.request.get(printUrl)).status()).toBeLessThan(500);
  await visitor.goto(printUrl);
  await expect(visitor.getByText(t.notFound)).toBeVisible();
  await expect(visitor.getByText("Basanti pulao")).toHaveCount(0);
  await shot(visitor, info, "print-not-found");
  await expect(async () => {
    await page.reload();
    await expect(page.getByText(/\b1\b/).filter({ hasText: put(s.opened.split("{")[0]!, {}).trim() }).first()).toBeVisible({ timeout: 2_000 });
  }).toPass();

  await page.getByRole("button", { name: new RegExp(`^${put(s.stopNamed, { date: "" }).trim()}`) }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: s.stop, exact: true }).click();
  await expect(page.getByText(s.state.revoked)).toBeVisible();
  await visitor.goto(path);
  await expect(visitor.getByRole("heading", { name: s.gone.title })).toBeVisible();
  await shot(visitor, info, "share-gone");
  await visitor.context().close();
});

test("a customer makes an invitation with a photo", async ({ page, gotoLocale, appLocale, browser }, info) => {
  test.slow();
  const { t, s } = words(appLocale);
  const phone = info.project.name.endsWith("-360") || info.project.name.endsWith("-768");
  await ownAddress(page);
  await gotoLocale("/register");
  await registerCustomer(page, appLocale);
  await gotoLocale("/account/designs/invitations/new");
  await expect(page.getByRole("heading", { level: 1, name: t.invitationTitle })).toBeVisible();

  // The occasion brings its own words and design, until something has been written.
  await page.getByRole("combobox", { name: t.occasion }).click();
  await page.getByRole("option", { name: t.occasions.annaprashan }).click();
  await expect(field(page, t.fields.title)).toHaveValue(designs_bn.starter.annaprashan.title);
  await expect(page.getByRole("radio", { name: new RegExp(`^${t.templates.payesh.name}`) })).toBeChecked();
  await page.getByRole("combobox", { name: t.occasion }).click();
  await page.getByRole("option", { name: t.occasions.wedding }).click();
  if (appLocale === "en") await page.getByRole("radio", { name: t.languages.en, exact: true }).click();
  const en = appLocale === "en";
  await field(page, t.fields.firstName).fill(en ? "Lakshmi" : "লক্ষ্মীশ্রী");
  await field(page, t.fields.secondName).fill(en ? "Shreyas" : "চন্দ্রকান্ত");
  await field(page, t.fields.venue).fill(en ? "Utsav Bhavan" : "উৎসব ভবন, বর্দ্ধমান");
  await field(page, t.fields.hosts).fill(en ? "The Sen family" : "সেন পরিবার");
  await page.getByRole("combobox", { name: t.fields.time }).or(page.getByLabel(t.fields.time, { exact: true })).first().waitFor();
  await shot(page, info, "designs-invitation-editor");
  if (phone) await page.getByRole("radio", { name: t.preview, exact: true }).click();
  await expect(page.getByText(put(t.examplesFor.split("{")[0]!, {}).trim())).toBeVisible();
  if (phone) await page.getByRole("radio", { name: t.edit, exact: true }).click();

  await page.locator("input[type=file]").setInputFiles({ name: "us.jpg", mimeType: "image/jpeg", buffer: await photo(page) });
  await expect(page.getByText(t.photoReady)).toBeVisible();
  await page.getByRole("button", { name: t.save, exact: true }).click();
  await expect(page).toHaveURL(/\/account\/designs\/invitations\/[0-9a-f]{24}$/);
  if (phone) await page.getByRole("radio", { name: t.preview, exact: true }).click();
  const picture = page.locator("[data-card-photo]").filter(SEEN);
  await expect.poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1200);
  const address = (await picture.getAttribute("src"))!;
  await shot(page, info, "designs-invitation-saved");
  await savePicture(page, info, "designs-invitation-picture", t.savePicture);

  // Through the link the photo is shown; without it nobody gets it.
  await page.getByRole("button", { name: s.create }).click();
  const path = new URL(await page.getByRole("textbox", { name: s.link }).inputValue()).pathname;
  const visitor = await (await browser.newContext({ viewport: page.viewportSize()! })).newPage();
  await ownAddress(visitor);
  expect((await visitor.request.get(address)).status()).toBe(404);
  await visitor.goto(path);
  const shown = visitor.locator("[data-card-photo]");
  await expect.poll(() => shown.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1200);
  await shot(visitor, info, "share-invitation");
  const opens = visitor.context().waitForEvent("page");
  await visitor.getByRole("link", { name: t.openPrint }).click();
  const paper = await opens;
  await expect.poll(() => paper.locator("[data-card-photo]").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1200);
  await shot(paper, info, "designs-print-invitation");
  await visitor.context().close();

  await gotoLocale("/account/designs");
  const name = en ? "Lakshmi and Shreyas" : "লক্ষ্মীশ্রী ও চন্দ্রকান্ত";
  await expect(page.getByRole("link", { name })).toBeVisible();
  await shot(page, info, "designs-list");
  await page.getByRole("button", { name: put(t.removeNamed, { name }) }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: t.remove, exact: true }).click();
  await expect(page.getByText(t.emptyTitle)).toBeVisible();
  expect((await page.request.get(address)).status()).toBe(404);
});
