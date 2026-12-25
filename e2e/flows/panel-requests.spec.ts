import { signInOwner } from "../helpers/accounts";
import { expect, test } from "../helpers/fixtures";

/**
 * Signed-in pages are not fetched ahead (D-127). Before, one look at an owner page asked the server for every
 * page in the menu, and again after every save, so the owner's own click had to wait for them.
 */
test("the owner panel asks only for the page that is opened", async ({ page }, info) => {
  test.skip(info.project.name !== "en-1440", "the same code in every size and language");
  await signInOwner(page);
  await expect(page.getByRole("navigation", { name: "Owner panel" })).toBeVisible();

  const ahead: string[] = [];
  page.on("request", (request) => {
    if (request.headers()["next-router-prefetch"]) ahead.push(new URL(request.url()).pathname);
  });
  await page.getByRole("navigation", { name: "Owner panel" }).getByRole("link", { name: "Enquiries" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Enquiries" })).toBeVisible();
  await page.getByRole("link", { name: "Messages" }).click();
  await expect(page).toHaveURL(/view=messages/);
  await page.waitForLoadState("networkidle");
  expect(ahead).toEqual([]);
});
