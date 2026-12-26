import { randomBytes } from "node:crypto";
import type { Page } from "@playwright/test";
import { ownAddress, registerCustomer, signInOwner } from "../helpers/accounts";
import { builderPage, dishName } from "../helpers/builder";
import { type AppLocale, expect, test } from "../helpers/fixtures";
import { shot } from "../helpers/screens";
import packages_bn from "../../messages/bn/packages.json";
import packages_en from "../../messages/en/packages.json";
import pricing_bn from "../../messages/bn/pricing.json";
import pricing_en from "../../messages/en/pricing.json";
import quotation_bn from "../../messages/bn/quotation.json";
import quotation_en from "../../messages/en/quotation.json";
import site_bn from "../../messages/bn/site.json";
import site_en from "../../messages/en/site.json";

/**
 * TP-01 and TP-02 (§20) with amounts, and cases 12 and 13 (§9.7), all through the screens. The rates are
 * the made-up ones of §9.7: food 300/400/500/600/700 by menu size, ₹20 less from 200 guests and ₹40
 * from 500; food and serving ₹80 more, complete ₹150 more; serving only 90/90/80/70/70.
 */
test.describe.configure({ mode: "serial" });

const TEN = ["chilli-baby-corn", "chicken-tikka", "salad", "baby-naan", "chana-masala", "basanti-pulao", "white-rice", "mixed-vegetable", "doi-katla", "mutton-kosha"];
const FOUR_MORE = ["chicken-kosha", "paneer", "papad", "sandesh"];
const EIGHTEEN = [...TEN, ...FOUR_MORE, "puri", "radhaballabhi", "tomato-chutney", "mishti-doi"];
const PACKAGE = "Case 12 package";

const saved = (page: Page) => expect(page.getByText(/^Saved\./).filter({ visible: true }).first()).toBeVisible();
const choose = async (page: Page, label: string, option: string | RegExp) => {
  await page.getByRole("combobox", { name: label, exact: true }).click();
  await page.getByRole("option", { name: option }).first().click();
};

/** Pastes a block into the rate table, as from a spreadsheet. */
async function pasteRates(page: Page, first: string, rows: number[][]) {
  await page.getByRole("textbox", { name: first, exact: true }).evaluate((box, text) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text", text);
    box.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }));
  }, rows.map((r) => r.join("\t")).join("\n"));
}

async function oneServicePrice(page: Page, name: string, amount: string) {
  await page.goto(`/admin/services?q=${encodeURIComponent(name)}`);
  await page.getByRole("link", { name, exact: true }).click();
  await page.getByRole("link", { name: "Add a price" }).click();
  await choose(page, "How is it charged?", "One price for the event");
  await page.getByLabel("Selling price").fill(amount);
  await page.getByRole("button", { name: "Save price" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}

test("the owner sets rates and prices", async ({ page }) => {
  test.setTimeout(240_000);
  await ownAddress(page);
  await signInOwner(page);

  // Another spec of a full run leaves a 5 % offer behind; it would change every total here.
  await page.goto("/admin/pricing?view=discounts");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const offer = page.getByRole("link", { name: "Browser test offer" });
  if ((await offer.count()) > 0) {
    await offer.first().click();
    await page.getByLabel("In use").uncheck();
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Pricing Management" }).or(page.getByText(/^Saved\./)).first()).toBeVisible();
  }

  await page.goto("/admin/catering/pricing");
  const less = [0, 0, 20, 40, 40];
  for (const [type, more] of [["Food only", 0], ["Food and serving", 80], ["Complete catering", 150]] as const) {
    await page.getByRole("radio", { name: type }).click();
    await pasteRates(page, "Rate for 1–6 items, 1–99 guests", [300, 400, 500, 600, 700].map((food) => less.map((l) => food + more - l)));
  }
  await page.getByRole("radio", { name: "Serving only" }).click();
  const serving = [90, 90, 80, 70, 70];
  await pasteRates(page, "Rate for 1–6 items, 1–99 guests", [300, 400, 500, 600, 700].map(() => serving));
  await page.getByRole("button", { name: "Save as a new version" }).click();
  await saved(page);

  await page.goto("/admin/catering");
  await page.getByRole("radio", { name: "Food only" }).click();
  for (const [name, amount] of [["Serving staff", "3000"], ["Plates and utensils", "2000"]] as const) {
    await page.getByRole("button", { name: `Set the price of ${name}` }).click();
    await choose(page, "How is it charged?", "One price for the event");
    await page.getByLabel("Selling price").filter({ visible: true }).fill(amount);
    await page.getByRole("button", { name: `Close the price of ${name}` }).click();
  }
  await page.getByRole("button", { name: "Save catering types" }).click();
  await saved(page);

  await page.goto("/admin/catering/dishes?q=reshmi");
  await page.getByRole("link", { name: "Chicken Reshmi Kebab" }).first().click();
  await choose(page, "Class", "Premium");
  await page.getByLabel("Extra per plate").fill("40");
  await page.getByRole("button", { name: "Save changes" }).click();
  await saved(page);
  await page.goto("/admin/catering/dishes?view=counter");
  await page.getByRole("link", { name: /fuchka/i }).first().click();
  await choose(page, "How is the counter charged?", "One price for the event");
  await page.getByLabel("Selling price", { exact: true }).fill("5000");
  await page.getByRole("button", { name: "Save changes" }).click();
  await saved(page);
  await oneServicePrice(page, "Stage decoration", "10000");
});

test("the owner makes the package of case 12 from the Catering Base Package", async ({ page }, info) => {
  test.setTimeout(240_000);
  await ownAddress(page);
  await signInOwner(page);
  await page.goto("/admin/packages");
  await page.getByRole("link", { name: "Catering Base Package" }).first().click();
  const original = page.url();
  await page.getByRole("button", { name: "Make a copy" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Make a copy" }).click();
  await expect(page).not.toHaveURL(original);
  await page.getByRole("textbox", { name: "Name in English" }).fill(PACKAGE);
  await page.getByRole("textbox", { name: "Name in Bengali" }).fill("");
  await choose(page, "Catering type", "Food and serving");
  await page.getByRole("textbox", { name: "Number of guests the base price is for" }).fill("300");
  const remove = page.getByRole("button", { name: /^Remove .* with its dishes$/ });
  while ((await remove.count()) > 0) await remove.first().click();
  await page.getByRole("button", { name: "Add a part of the menu" }).click();
  await page.getByRole("textbox", { name: "Title in English" }).fill("Dinner");
  for (const [i, slug] of TEN.entries()) {
    if (i > 0) await page.getByRole("button", { name: "Add a place" }).click();
    await page.getByRole("combobox", { name: `Dish for place ${i + 1}`, exact: true }).click();
    await page.getByPlaceholder("Search in English or Bengali").fill(dishName(slug, "en"));
    await page.getByRole("option", { name: new RegExp(`^${dishName(slug, "en")}`) }).first().click();
  }
  await expect(page.getByText("10 places on the menu, 10 items", { exact: false })).toBeVisible();
  await page.getByRole("textbox", { name: /^Base price/ }).fill("135000");
  await page.getByRole("checkbox", { name: "Featured" }).check();
  await page.getByRole("button", { name: "Save changes" }).click();
  await saved(page);
  await expect(page.getByText("₹1,35,000").first()).toBeVisible();
  await page.getByRole("button", { name: "Put on the website" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Put on the website" }).click();
  await expect(page.getByRole("button", { name: "Hide", exact: true })).toBeVisible();
  await shot(page, info, "admin-package-priced");
});

for (const [appLocale, viewport] of [["en", { width: 1440, height: 900 }], ["bn", { width: 360, height: 780 }]] as const) {
  test.describe(`${appLocale} at ${viewport.width}`, () => {
    test.use({ appLocale, viewport });
    const names = (appLocale === "bn" ? pricing_bn : pricing_en).cateringTypes;
    const lines = (appLocale === "bn" ? pricing_bn : pricing_en).lines;
    const extra = (appLocale === "bn" ? pricing_bn : pricing_en).components;
    /** The number that counts up and the one that is read out must both have arrived. */
    const total = (page: Page, amount: string) =>
      expect(builderPage(page, appLocale as AppLocale).total.locator('[data-slot="price"]').last()).toHaveText(new RegExp(`^(${amount}){1,2}$`));
    /** The new screens at every size (§0.3); this project itself runs once for each language. */
    const everySize = async (page: Page, name: string) => {
      for (const [width, height] of [[360, 780], [768, 1024], [1440, 900]] as const) {
        await page.setViewportSize({ width, height });
        await shot(page, test.info(), `${name}-${appLocale}-${width}`);
      }
      await page.setViewportSize(viewport);
    };
    const type = async (page: Page, to: keyof typeof names) => {
      const { t } = builderPage(page, appLocale);
      await page.getByRole("combobox", { name: t.basics.type, exact: true }).click();
      await page.getByRole("option", { name: names[to], exact: true }).click();
    };
    /** The lines of the breakdown, which a phone shows in a sheet. */
    const breakdown = async (page: Page, check: (inside: ReturnType<Page["locator"]>) => Promise<void>, name: string) => {
      const phone = viewport.width < 768;
      if (phone) await page.locator('[data-slot="price-summary-bar"] button').first().click();
      await check(phone ? page.getByRole("dialog") : page.locator("aside").filter({ visible: true }).last());
      await shot(page, test.info(), `${name}-${appLocale}`);
      if (phone) await page.keyboard.press("Escape");
    };

    test("catering: sizes, types, premium, counter and extras (TP-01)", async ({ page }) => {
      test.setTimeout(240_000);
      await ownAddress(page);
      await registerCustomer(page, appLocale);
      await page.goto(`/${appLocale}/build/catering?dishes=${EIGHTEEN.slice(0, 8).join(",")}`);
      const b = builderPage(page, appLocale);
      const { t } = b;
      await type(page, "FOOD_ONLY");
      await b.guests.fill("100");
      await total(page, "₹40,000"); // 8 items
      await b.add(...EIGHTEEN.slice(8, 10));
      await total(page, "₹40,000"); // 10 items: the same range
      await b.add(...EIGHTEEN.slice(10, 14));
      await total(page, "₹50,000");
      await b.add(...EIGHTEEN.slice(14));
      await expect(b.rows).toHaveCount(18);
      await total(page, "₹60,000");
      for (const slug of EIGHTEEN.slice(14)) await b.button(t.editor.remove, slug).click();
      await total(page, "₹50,000");

      // ₹40 more on every plate for the premium dish that takes a place.
      await b.button(t.editor.replace, "papad").click();
      await page.getByRole("dialog").getByRole("searchbox").fill("reshmi");
      await page.getByRole("dialog").getByRole("button", { name: `${t.replace.choose}: ${dishName("chicken-reshmi-kebab", appLocale)}` }).click();
      await total(page, "₹54,000");
      await b.guests.fill("200");
      await total(page, "₹1,04,000"); // 480 + 40
      await b.add("fuchka");
      await total(page, "₹1,09,000"); // the counter, which is no menu item
      const extras = page.getByRole("region", { name: t.extras.title });
      await extras.getByRole("checkbox", { name: extra.serving_staff }).check();
      await extras.getByRole("checkbox", { name: extra.utensils_crockery }).check();
      await total(page, "₹1,14,000");
      await breakdown(
        page,
        async (inside) => {
          await expect(inside.getByText(lines.counter, { exact: false }).or(inside.getByText(dishName("fuchka", appLocale))).first()).toBeVisible();
          await expect(inside.getByText("₹3,000").first()).toBeVisible();
        },
        "builder-price",
      );
      await extras.getByRole("checkbox", { name: extra.utensils_crockery }).uncheck();
      await type(page, "FOOD_SERVING"); // serving staff is part of the rate now and leaves the extras
      await total(page, "₹1,25,000");
      await type(page, "COMPLETE");
      await total(page, "₹1,39,000");
      await type(page, "SERVING_ONLY"); // never charges for food
      await total(page, "₹16,000");
      await type(page, "FOOD_SERVING");

      await page.getByRole("button", { name: t.save.save, exact: true }).filter({ visible: true }).click();
      await expect(b.status).toHaveText(t.save.saved);
      await expect(page).toHaveURL(/\/build\/catering\/[a-f0-9]{24}$/);
      await page.reload();
      await expect(b.guests).toHaveValue("200");
      await total(page, "₹1,25,000");
      await page.goto(`/${appLocale}/account/menus`);
      await expect(page.getByText("₹1,25,000").first()).toBeVisible();
    });

    test("the package on the website: home, list, filters and its own page (PUB-06, LP-05)", async ({ page }) => {
      test.setTimeout(120_000);
      const site = appLocale === "bn" ? site_bn : site_en;
      const t = site.packages;
      const link = page.locator("main").getByRole("link", { name: PACKAGE });
      await page.goto(`/${appLocale}`);
      await expect(link).toBeVisible();
      await page.goto(`/${appLocale}/catering`);
      await expect(link).toBeVisible();
      await page.locator("footer").getByRole("link", { name: site.nav.packages }).click();
      await expect(page.getByRole("heading", { level: 1, name: t.title })).toBeVisible();
      await expect(link).toBeVisible();
      await expect(page.getByText("₹1,35,000").first()).toBeVisible();
      await everySize(page, "site-packages-list");
      await page.goto(`/${appLocale}/packages?guests=300&budget=1-3l&event=wedding`);
      await expect(link).toBeVisible();
      await page.goto(`/${appLocale}/packages?budget=over-10l`);
      await expect(page.getByText(t.none)).toBeVisible();
      await page.getByRole("link", { name: t.clear }).click();
      await link.click();
      await expect(page).toHaveURL(new RegExp(`/${appLocale}/packages/case-12-package$`));
      await expect(page.getByRole("heading", { level: 1, name: PACKAGE })).toBeVisible();
      await expect(page.getByText("₹1,35,000").first()).toBeVisible();
      await expect(page.getByText(dishName("doi-katla", appLocale)).first()).toBeVisible();
      await everySize(page, "site-package");
      await page.getByRole("link", { name: t.customise }).click();
      await expect(page).toHaveURL(/\/build\/package\/case-12-package$/);
      await total(page, "₹1,35,000");
    });

    test("the thali on the landing page asks the engine (LP-04)", async ({ page }) => {
      const t = (appLocale === "bn" ? site_bn : site_en).home.plate;
      await page.goto(`/${appLocale}`);
      const price = page.getByTestId("plate-price");
      const amount = (text: string) => expect(price.locator('[data-slot="price"]')).toHaveText(new RegExp(`^(${text}){1,2}$`));
      const dish = (slug: string) => page.getByRole("button", { name: dishName(slug, appLocale), exact: true });
      await dish("doi-katla").click(); // the fifth dish
      await amount("₹45,000"); // complete, 100 guests, 1–6 dishes: 450
      await dish("papad").click();
      await dish("paneer").click();
      await amount("₹55,000"); // seven dishes: the next size
      await dish("fuchka").click();
      await amount("₹60,000"); // the counter costs ₹5,000 and is no menu item
      await page.getByLabel(t.guests, { exact: true }).selectOption("200");
      await amount("₹1,11,000"); // 530 × 200 + 5,000
      for (const width of [768, 1440, 360]) {
        await page.setViewportSize({ width, height: 900 });
        await page.locator("section[aria-labelledby=plate]").screenshot({ path: `e2e/.screenshots/site-plate-priced-${appLocale}-${width}.png` });
      }
    });

    test("a package made one's own: cases 12 and 13, services, save and reopen (TP-02)", async ({ page }) => {
      test.setTimeout(240_000);
      const texts = appLocale === "bn" ? packages_bn : packages_en;
      await ownAddress(page);
      await registerCustomer(page, appLocale);
      const address = `/${appLocale}/build/package/case-12-package`;
      await page.goto(address);
      const b = builderPage(page, appLocale);
      const { t } = b;
      await expect(page.getByText(texts.from.replace("{name}", PACKAGE))).toBeVisible();
      await total(page, "₹1,35,000");
      await b.add(...FOUR_MORE);
      await total(page, "₹1,65,000");
      await b.guests.fill("350");
      await total(page, "₹1,93,000"); // case 12
      await breakdown(
        page,
        async (inside) => {
          await expect(inside.getByText(lines.package_base).first()).toBeVisible();
          await expect(inside.getByText("₹30,000").first()).toBeVisible();
          await expect(inside.getByText("₹28,000").first()).toBeVisible();
        },
        "builder-case-12",
      );
      await type(page, "COMPLETE");
      await total(page, "₹2,17,500"); // case 13

      const services = page.getByRole("region", { name: t.services.title });
      const stage = appLocale === "bn" ? /মঞ্চ|স্টেজ/ : /Stage decoration/;
      await services.getByRole("button", { name: t.services.add }).click();
      await page.getByRole("dialog").getByRole("searchbox").fill("stage");
      await shot(page, test.info(), "builder-add-service");
      await page.getByRole("dialog").getByRole("button", { name: stage }).first().click();
      await page.keyboard.press("Escape");
      await total(page, "₹2,27,500");
      await shot(page, test.info(), "builder-package");
      await services.getByRole("button", { name: stage }).click();
      await total(page, "₹2,17,500");
      await page.getByRole("button", { name: t.editor.undo }).click();
      await total(page, "₹2,27,500");
      await services.getByRole("button", { name: stage }).click();

      const theme = page.getByRole("radiogroup", { name: t.theme.title }).getByRole("radio").first();
      await theme.check();
      await everySize(page, "builder-package-theme");

      await page.getByRole("button", { name: t.save.save, exact: true }).filter({ visible: true }).click();
      await expect(b.status).toHaveText(t.save.saved);
      await expect(page).toHaveURL(/\/build\/package\/draft\/[a-f0-9]{24}$/);
      await page.reload();
      await expect(b.rows).toHaveCount(14);
      await expect(theme).toBeChecked();
      await total(page, "₹2,17,500");

      // The package itself is as before (PKG-06).
      await page.goto(address);
      await expect(b.rows).toHaveCount(10);
      await expect(b.guests).toHaveValue("300");
      await total(page, "₹1,35,000");
    });
  });
}

for (const appLocale of ["en", "bn"] as const) {
  test(`a quotation from the package, in ${appLocale} (QT-01)`, async ({ page }, info) => {
    test.setTimeout(180_000);
    const quotation = appLocale === "bn" ? quotation_bn : quotation_en;
    const press = (name: string) => page.getByRole("button", { name, exact: true }).filter({ visible: true });
    await ownAddress(page);
    await signInOwner(page);
    const name = `Mita ${randomBytes(3).toString("hex")}`;
    await page.goto("/admin/enquiries/new");
    await page.getByLabel("Customer’s name").fill(name);
    await page.getByLabel("Mobile number").fill("98" + String(Math.floor(10_000_000 + Math.random() * 89_999_999)));
    if (appLocale === "bn") await choose(page, "Language of the quotation", "Bengali");
    await choose(page, "Event", /./);
    await page.getByLabel("Place").fill("Howrah");
    await page.getByLabel("Guests").fill("350");
    await page.getByLabel("Catering", { exact: true }).check();
    await press("Save the request").click();
    await expect(page).toHaveURL(/\/admin\/bookings\/[0-9a-f]{24}$/);

    await page.goto("/admin/quotations/new");
    const part = page.locator("section").filter({ has: page.getByRole("heading", { name: "From a package" }) }).last();
    await part.getByRole("combobox", { name: "Package" }).click();
    await page.getByRole("option", { name: PACKAGE }).click();
    await part.getByRole("combobox", { name: "For which booking" }).click();
    await page.getByPlaceholder("Search by name or number").fill(name);
    await page.getByRole("option", { name }).click();
    await shot(page, info, `admin-quotation-new-package-${appLocale}`);
    await press("Start from this package").click();
    await expect(page).toHaveURL(/\/admin\/quotations\/[0-9a-f]{24}$/);
    const price = page.getByRole("region", { name: "Price" });
    // 50 more guests at ₹460 on top of the base price; the owner adds a service.
    await expect(price.getByText("₹1,58,000").first()).toBeVisible();
    await page.getByRole("combobox", { name: "Add a service" }).click();
    await page.getByPlaceholder("Search services").fill("stage");
    await page.getByRole("option", { name: /^Stage decoration/ }).first().click();
    await expect(price.getByText("₹1,68,000").first()).toBeVisible();
    await shot(page, info, `admin-quotation-package-${appLocale}`);
    await press("Send to the customer").click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Send the quotation" }).click();
    await expect(page.getByRole("heading", { name: "Your figures" })).toBeVisible();
    const id = new URL(page.url()).pathname.split("/").at(-1)!;
    await page.goto(`/print/quotation/${id}`);
    await expect(page.locator(".quotation-paper")).toHaveAttribute("lang", appLocale);
    await expect(page.getByText(quotation.groups.package, { exact: true })).toBeVisible();
    await expect(page.getByText(PACKAGE)).toBeVisible();
    await expect(page.getByText("₹1,68,000").first()).toBeVisible();
    await shot(page, info, `quotation-print-package-${appLocale}`);
    await page.pdf({ path: `e2e/.screenshots/quotation-print-package-${appLocale}.pdf`, preferCSSPageSize: true, printBackground: true });
  });
}

test("the customers' versions left the owner's package as it was (PKG-06)", async ({ page }) => {
  await ownAddress(page);
  await signInOwner(page);
  await page.goto("/admin/packages");
  await page.getByRole("link", { name: PACKAGE }).first().click();
  await expect(page.getByText("10 places on the menu, 10 items", { exact: false })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Number of guests the base price is for" })).toHaveValue("300");
  await expect(page.getByRole("textbox", { name: /^Base price/ })).toHaveValue(/135000|1,35,000/);
});
