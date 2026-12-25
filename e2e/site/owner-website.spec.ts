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
  const name = `event-${info.project.name}.jpg`;
  // A colour of its own per run: the same photo twice is refused.
  const colour = { r: 20 + info.workerIndex, g: 60 + info.project.name.length, b: info.project.use.viewport!.width % 255 };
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
  await expect.poll(async () => (await (await page.request.get("/en/gallery")).text()).includes(folder)).toBe(true);

  await item.getByRole("link", { name }).click();
  await expect(page.getByLabel("Title (English)")).toBeVisible();
  await shot(page, info, "admin-gallery-item");
  await page.goto("/admin/gallery");
  await item.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Remove" }).click();
  await expect(item).toHaveCount(0);
  await expect.poll(async () => (await (await page.request.get("/en/gallery")).text()).includes(folder)).toBe(false);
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

test("a testimonial needs permission and shows without a rating", async ({ page }, info) => {
  test.skip(info.project.name !== "en-1440", "one change to the shared site is enough");
  await page.goto("/admin/reviews/new");
  await page.getByLabel("Their words").fill("The kosha was the talk of the evening.");
  await page.getByLabel("Name to show").fill("S. Das");
  await page.getByLabel("How they gave permission").fill("PLANTED phone call");
  await page.getByRole("button", { name: "Save testimonial" }).click();
  await expect(page.locator("#permission-error")).toBeVisible();
  await shot(page, info, "admin-testimonial");
  // The date picker has tests of its own; here today is chosen with the keyboard.
  await page.getByLabel("When they said it").click();
  await page.keyboard.press("Enter");
  await page.getByLabel(/agreed to be named/).check();
  await page.getByRole("button", { name: "Save testimonial" }).click();
  await expect(page).toHaveURL(/\/admin\/reviews$/);
  await shot(page, info, "admin-reviews");
  await page.goto("/en/reviews");
  await expect(page.getByText("The kosha was the talk of the evening.")).toBeVisible();
  expect(await page.content()).not.toContain("PLANTED");
  await shot(page, info, "site-reviews-filled");
  await page.goto("/admin/reviews");
  await page.getByRole("button", { name: "Hide", exact: true }).click();
  await expect(page.getByRole("button", { name: "Show", exact: true })).toBeVisible();
});
