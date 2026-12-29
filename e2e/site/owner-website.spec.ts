import { randomBytes } from "node:crypto";
import sharp from "sharp";
import { ownAddress, signInOwner } from "../helpers/accounts";
import { expect, test } from "../helpers/fixtures";
import { shot } from "../helpers/screens";

/**
 * What the owner does for the website. Runs once per size (the owner panel is in English). Each change
 * belongs to this run only, or is put back, because other tests look at the same site.
 */
test.beforeEach(async ({ page }, info) => {
  test.skip(!info.project.name.startsWith("en-"), "the owner panel is in English");
  test.setTimeout(120_000);
  await ownAddress(page);
  await signInOwner(page);
});

test("photos: upload, publish with consent, show and remove", async ({ page }, info) => {
  await page.goto("/admin/gallery");
  await shot(page, info, "admin-gallery");
  // A name and a colour of its own per run: the same photo twice is refused.
  const run = Date.now();
  const name = `event-${info.project.name}-${run}.jpg`;
  const colour = { r: run % 251, g: (run >> 8) & 255, b: info.workerIndex * 16 + info.project.name.length };
  const buffer = await sharp({ create: { width: 900, height: 700, channels: 3, background: colour } }).jpeg().toBuffer();
  await page.locator('input[type="file"][multiple]').setInputFiles({ name, mimeType: "image/jpeg", buffer });
  await expect(page.getByText("1 of 1 added.")).toBeVisible({ timeout: 30_000 });

  const item = page.getByRole("listitem").filter({ hasText: name });
  await expect(item.getByText("Unpublished")).toBeVisible();
  await item.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  const now = page.getByRole("button", { name: "Publish now" });
  await expect(now).toBeDisabled();
  await page.getByLabel(/agreed that I may show them/).check();
  await expect(now).toBeDisabled();
  await page.getByLabel(/real events done by my business/).check();
  await shot(page, info, "admin-gallery-publish");
  await now.click();
  await expect(item.getByText("Published", { exact: true })).toBeVisible();

  const src = await item.locator("img").getAttribute("src");
  const folder = src!.split("/").at(-2)!;
  const shown = async () => (await (await page.request.get("/en/gallery")).text()).includes(folder);
  // Usually at once; up to 5 seconds when a visitor asked for the page during the change (D-126).
  await expect.poll(shown, { timeout: 20_000 }).toBe(true);

  await item.getByRole("link", { name }).click();
  await expect(page.getByLabel("Title (English)").filter({ visible: true })).toBeVisible();
  await shot(page, info, "admin-gallery-item");
  await page.goto("/admin/gallery");
  await item.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Remove" }).click();
  await expect(item).toHaveCount(0);
  await expect.poll(shown, { timeout: 20_000 }).toBe(false);
});

test("website texts, policies and themes", async ({ page }, info) => {
  await page.goto("/admin/business-profile/content");
  await shot(page, info, "admin-content");
  await page.goto("/admin/business-profile/content/terms");
  await shot(page, info, "admin-content-terms");
  await page.goto("/admin/business-profile/themes");
  await shot(page, info, "admin-themes");
  await page.getByRole("main").getByRole("link", { name: "Royal", exact: false }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await shot(page, info, "admin-theme");
  await page.goto("/admin/setup");
  await expect(page.getByText("Policies", { exact: true }).first()).toBeVisible();
  await shot(page, info, "admin-setup-website");
});

test("a new question appears on the website at once", async ({ page }, info) => {
  test.skip(info.project.name !== "en-1440", "one change to the shared site is enough");
  const empty = await (await page.request.get("/en/faq")).text();
  expect(empty).not.toContain("Do you serve outside Kolkata?");
  await page.goto("/admin/business-profile/content/faq");
  await page.getByRole("button", { name: "Add question" }).click();
  await page.getByLabel("Question (English)").fill("Do you serve outside Kolkata?");
  await page.getByLabel("Question (Bengali)").fill("কলকাতার বাইরেও কি কাজ করেন?");
  await page.getByLabel("Answer (English)").fill("Yes. Tell us the place and we answer with what is possible.");
  await page.getByLabel("Answer (Bengali)").fill("হ্যাঁ। জায়গার নাম জানান, কী সম্ভব আমরা বলে দেব।");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved. The website shows it now.")).toBeVisible();

  await page.goto("/bn/faq");
  await expect(page.getByText("কলকাতার বাইরেও কি কাজ করেন?")).toBeVisible();
  expect(await page.locator('script[type="application/ld+json"]').allTextContents()).toEqual(expect.arrayContaining([expect.stringContaining("FAQPage")]));
  await shot(page, info, "site-faq-filled");

  await page.goto("/admin/business-profile/content/faq");
  await page.getByRole("button", { name: "Remove Question 1" }).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved. The website shows it now.")).toBeVisible();
});

test("an area the owner shows gets a page and a place in the menus", async ({ page }, info) => {
  test.skip(info.project.name !== "en-1440", "one change to the shared site is enough");
  await page.goto("/admin/pricing/zones/new");
  await page.getByLabel("Name in English").first().fill("Howrah test area");
  await page.getByLabel("PIN codes").fill("711101");
  await page.getByLabel(/Show on the/).check();
  await page.getByRole("button", { name: "Add area" }).click();
  await expect(page.getByRole("link", { name: "Howrah test area" })).toBeVisible();

  await page.goto("/en");
  await page.getByRole("contentinfo").getByRole("link", { name: "Service areas" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Howrah test area" })).toBeVisible();
  await expect(page.getByText("PIN codes: 711101")).toBeVisible();
  await shot(page, info, "site-areas-filled");

  await page.goto("/admin/pricing?view=zones");
  await page.getByRole("link", { name: "Howrah test area" }).click();
  await page.getByRole("button", { name: "Archive" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Archive" }).click();
  await expect(page).toHaveURL(/view=zones/); // the list opens once it is archived
  await expect(page.getByRole("heading", { level: 1 }).filter({ visible: true })).toHaveText("Pricing Management");
  await page.goto("/en/service-areas");
  await expect(page.getByText("Howrah test area")).toHaveCount(0);
});

test("a testimonial needs permission and shows without a rating", async ({ page }, info) => {
  test.skip(info.project.name !== "en-1440", "one change to the shared site is enough");
  const words = `The kosha was the talk of the evening. ${randomBytes(3).toString("hex")}`; // its own, so the test can be repeated
  await page.goto("/admin/reviews/new");
  await page.getByLabel("Their words").fill(words);
  await page.getByLabel("Name to show").fill("S. Das");
  await page.getByLabel("How they gave permission").fill("PLANTED phone call");
  await page.getByRole("button", { name: "Save testimonial" }).click();
  await expect(page.locator("#permission-error")).toBeVisible();
  await shot(page, info, "admin-testimonial");
  await page.getByLabel("When they said it").click();
  await page.locator("[data-today] button, button[data-today]").first().click();
  await page.getByLabel(/agreed to be named/).check();
  await page.getByRole("button", { name: "Save testimonial" }).click();
  await expect(page).toHaveURL(/\/admin\/reviews$/);
  await shot(page, info, "admin-reviews");
  // A page that another visitor asked for during the save may hold the old text until the second refresh (D-126).
  await expect(async () => {
    await page.goto("/en/reviews");
    await expect(page.getByText(words)).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
  expect(await page.content()).not.toContain("PLANTED");
  await shot(page, info, "site-reviews-filled");
  await page.goto("/admin/reviews");
  const mine = page.getByRole("listitem").filter({ hasText: words }); // customers' reviews stand here too
  await mine.getByRole("button", { name: "Hide", exact: true }).click();
  await expect(mine.getByRole("button", { name: "Show on the website", exact: true })).toBeVisible();
});
