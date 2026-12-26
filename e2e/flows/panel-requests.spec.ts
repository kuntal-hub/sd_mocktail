import { signInOwner } from "../helpers/accounts";
import { expect, test } from "../helpers/fixtures";

/**
 * The pages of the menu are not fetched ahead (D-127). Before, one look at an owner page asked the server for all of
 * them, and again after every save, so the owner's own click had to wait. Links inside a page still are.
 */
test("the pages of the owner menu are not fetched ahead", async ({ page }, info) => {
  test.skip(info.project.name !== "en-1440", "the same code in every size and language");
  await signInOwner(page);
  // A page without cards or rows that lead to the same places as the menu.
  await page.goto("/admin/enquiries?view=messages");
  await page.waitForLoadState("networkidle");
  const menu = page.getByRole("navigation", { name: "Owner panel" });
  const pages = await menu.getByRole("link").evaluateAll((links) => links.map((a) => (a as HTMLAnchorElement).pathname));
  expect(pages.length).toBeGreaterThan(5);

  const ahead: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (request.headers()["next-router-prefetch"] && pages.includes(pathname)) ahead.push(pathname);
  });
  await page.reload();
  await expect(menu).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(ahead).toEqual([]);
});
