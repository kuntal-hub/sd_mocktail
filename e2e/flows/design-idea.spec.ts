import studio_bn from "../../messages/bn/studio.json";
import studio_en from "../../messages/en/studio.json";
import { ownAddress, registerCustomer } from "../helpers/accounts";
import { expect, test } from "../helpers/fixtures";
import { shot } from "../helpers/screens";

/**
 * §14.1 with a service set up. Runs only beside a stand-in for Google (E2E_AI_URL, see scripts/e2e-server.ts):
 * the tests never ask the real service.
 */
test.skip(!process.env.E2E_AI_URL, "needs a stand-in for the outside service");

test("an idea is asked for, labelled, changed and kept", async ({ page, appLocale }, info) => {
  test.setTimeout(120_000);
  const t = appLocale === "bn" ? studio_bn : studio_en;
  await ownAddress(page);
  await registerCustomer(page, appLocale);
  await page.goto(`/${appLocale}/account/design-studio`);
  await expect(page.getByRole("heading", { name: t.idea.title })).toBeVisible();
  await expect(page.getByText(t.idea.photoNotice)).toBeVisible(); // before the button that takes a picture (AI-07)

  // Not a picture: said at once, and nothing is attached.
  const picker = page.locator('input[type="file"]');
  await picker.setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") });
  await expect(page.getByText(t.errors.photo)).toBeVisible();
  const png = await page.screenshot();
  await picker.setInputFiles({ name: "hall.png", mimeType: "image/png", buffer: png });
  await expect(page.getByText(t.idea.photoChosen.replace("{name}", "hall.png"))).toBeVisible();
  await expect(page.getByText(t.errors.photo)).toHaveCount(0);
  await page.getByLabel(new RegExp(`^${t.idea.wishes.replace("?", "\\?")}`)).fill("Marigold, call 98300 12345");
  await shot(page, info, "studio-idea-form");
  await page.getByRole("button", { name: t.idea.make, exact: true }).click();

  await expect(page.getByText(t.look.label, { exact: true })).toBeVisible();
  await expect(page.getByLabel(t.look.name, { exact: true })).not.toHaveValue("");
  await shot(page, info, "studio-idea");
  await page.getByRole("button", { name: t.look.save, exact: true }).click();
  await expect(page).toHaveURL(/\/account\/design-studio\/[a-f0-9]{24}$/);
  await expect(page.getByText(t.look.label, { exact: true }).filter({ visible: true })).toBeVisible();
});
