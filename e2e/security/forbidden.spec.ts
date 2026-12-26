import { randomBytes } from "node:crypto";
import { readdirSync } from "node:fs";
import type { Browser, Page } from "@playwright/test";
import { forbiddenInText } from "../../tests/setup/forbidden";
import { ownAddress, registerCustomer, registerVendor, signInOwner } from "../helpers/accounts";
import { expect, test } from "../helpers/fixtures";

/**
 * SEC-03 on finished pages: opens every page of src/app/[locale] as a visitor, a customer, a waiting
 * vendor and an approved vendor, and reads everything the server sends, not only what is visible.
 * A new page joins by itself; one with an id in its address needs an example below.
 */
const EXAMPLES: Record<string, string> = {
  "/[...rest]": "/no-such-page",
  // Made-up ids: the pages answer "not found", and must not say more than that.
  "/build/menu/[menuId]": "/build/menu/aaaaaaaaaaaaaaaaaaaaaaaa",
  "/account/menus/[menuId]/share": "/account/menus/aaaaaaaaaaaaaaaaaaaaaaaa/share",
  "/build/catering/[eventId]": "/build/catering/aaaaaaaaaaaaaaaaaaaaaaaa",
  "/build/package/[slug]": "/build/package/catering-base-package",
  "/build/package/draft/[eventId]": "/build/package/draft/aaaaaaaaaaaaaaaaaaaaaaaa",
  "/build/event/[eventId]": "/build/event/aaaaaaaaaaaaaaaaaaaaaaaa",
  "/build/service/[service]": "/build/service/decoration",
  "/build/service/draft/[eventId]": "/build/service/draft/aaaaaaaaaaaaaaaaaaaaaaaa",
  "/build/submitted/[enquiryNumber]": "/build/submitted/SD-ENQ-2026-99999",
  "/account/events/[eventId]": "/account/events/aaaaaaaaaaaaaaaaaaaaaaaa",
  "/account/events/[eventId]/guests": "/account/events/aaaaaaaaaaaaaaaaaaaaaaaa/guests",
  "/account/events/[eventId]/family": "/account/events/aaaaaaaaaaaaaaaaaaaaaaaa/family",
  "/account/events/[eventId]/timeline": "/account/events/aaaaaaaaaaaaaaaaaaaaaaaa/timeline",
  "/invite/[token]": `/invite/${"A".repeat(43)}`,
  "/account/events/[eventId]/share": "/account/events/aaaaaaaaaaaaaaaaaaaaaaaa/share",
  "/account/budget/[eventId]": "/account/budget/aaaaaaaaaaaaaaaaaaaaaaaa",
  "/r/[token]": `/r/${"A".repeat(43)}`,
  "/account/design-studio/[id]": "/account/design-studio/aaaaaaaaaaaaaaaaaaaaaaaa",
  "/account/designs/menu-cards/[id]": "/account/designs/menu-cards/new",
  "/account/designs/invitations/[id]": "/account/designs/invitations/new",
  "/services/[category]": "/services/catering",
  "/services/[category]/[service]": "/services/decoration/mandap",
  "/themes/[slug]": "/themes/royal",
  "/packages/[slug]": "/packages/catering-base-package", // a draft: the page must not show it
  // Someone else's record answers "not found"; tests/security/forbidden-bookings.test.ts reads real ones.
  "/account/bookings/[id]": "/account/bookings/0123456789abcdef01234567",
  "/account/bookings/[id]/payments": "/account/bookings/0123456789abcdef01234567/payments",
  "/account/bookings/[id]/tracker": "/account/bookings/0123456789abcdef01234567/tracker",
  "/account/bookings/[id]/review": "/account/bookings/0123456789abcdef01234567/review",
  "/account/bookings/[id]/quotation": "/account/bookings/0123456789abcdef01234567/quotation",
  "/vendor/assignments/[id]": "/vendor/assignments/0123456789abcdef01234567",
};
const SKIPPED = ["/dev/components"]; // sample data only, and answers 404 in production

const PAGES = readdirSync("src/app/[locale]", { recursive: true, encoding: "utf8" })
  .map((file) => `/${file.replaceAll("\\", "/")}`)
  .filter((file) => file.endsWith("/page.tsx"))
  .map((file) => file.replace(/\/page\.tsx$/, "").replace(/\/\([^)]+\)/g, ""))
  .filter((path) => !SKIPPED.includes(path));

test("nobody but the owner receives private details", async ({ page, browser, appLocale }, info) => {
  test.skip(info.project.name !== "en-1440", "the same responses at every size");
  test.setTimeout(360_000);
  const missing = PAGES.filter((path) => path.includes("[") && !EXAMPLES[path]);
  expect(missing, "add an example address for these pages").toEqual([]);

  const planted = [`PLANTED-C-${randomBytes(4).toString("hex")}`, `PLANTED-V-${randomBytes(4).toString("hex")}`];
  const customer = await person(browser);
  const waiting = await person(browser);
  const vendor = await person(browser);
  const customerEmail = await registerCustomer(customer, appLocale);
  await registerVendor(waiting, appLocale);
  const vendorEmail = await registerVendor(vendor, appLocale);

  await ownAddress(page);
  await signInOwner(page);
  await plant(page, "customers", customerEmail, "Ananya Test", planted[0]!);
  await plant(page, "vendors", vendorEmail, "Test Flowers", planted[1]!);
  await page.getByRole("button", { name: "Approve", exact: true }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Approve" }).click();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  const ownerSees = await (await page.request.get(page.url())).text();
  expect(forbiddenInText(ownerSees, { planted }), "the check works on a real page").toContain(`"${planted[1]}"`);

  const people = { visitor: await person(browser), customer, waiting, vendor };
  await Promise.all(
    Object.entries(people).map(async ([who, visitor]) => {
      const found: string[] = [];
      const reading: Promise<void>[] = [];
      let read = 0;
      visitor.on("response", (response) => {
        if (!["document", "fetch", "xhr"].includes(response.request().resourceType())) return;
        reading.push(
          response.text().then(
            (body) => {
              read += 1;
              const problems = forbiddenInText(body, { planted });
              if (problems.length > 0) found.push(`${new URL(response.url()).pathname}: ${problems.join(", ")}`);
            },
            () => {}, // a redirect has no body
          ),
        );
      });
      for (const path of PAGES) {
        await visitor.goto(`/${appLocale}${EXAMPLES[path] ?? path}`, { waitUntil: "load" });
      }
      await Promise.all(reading);
      expect(read, `${who}: responses read`).toBeGreaterThanOrEqual(PAGES.length);
      expect(found, `sent to the ${who}`).toEqual([]);
      await visitor.context().close();
    }),
  );
});

async function person(browser: Browser): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await ownAddress(page);
  return page;
}

/** The owner writes a private note about someone and stays on that person's page. */
async function plant(page: Page, list: "customers" | "vendors", email: string, name: string, note: string) {
  await page.goto(`/admin/${list}?q=${encodeURIComponent(email)}`);
  await page.getByRole("link", { name }).filter({ visible: true }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await page.getByLabel("Your notes").fill(note);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved.", { exact: true })).toBeVisible();
}
