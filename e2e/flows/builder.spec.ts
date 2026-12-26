import share_bn from "../../messages/bn/share.json";
import share_en from "../../messages/en/share.json";
import { ownAddress, registerCustomer } from "../helpers/accounts";
import { builderPage, dishName } from "../helpers/builder";
import { expect, test } from "../helpers/fixtures";
import { shot } from "../helpers/screens";

/**
 * TP-01 (catering) for everyone, in both languages and at every size. The shared test business has no
 * rates, so prices read "Price on Request" here; amounts are tested in e2e/prices.
 */
test.beforeEach(async ({ page, consoleErrors }) => {
  test.slow();
  void consoleErrors;
  await ownAddress(page);
});

test("a guest plans a menu, creates an account and finds it saved", async ({ page, gotoLocale, appLocale }, info) => {
  await gotoLocale("/build/menu");
  const b = builderPage(page, appLocale);
  const { t } = b;
  await expect(b.menu.getByText(t.editor.emptyTitle)).toBeVisible();
  await shot(page, info, "builder-empty");

  // Found by Bengali letters and by a Latin spelling (MB-01).
  await b.show("dishes");
  for (const word of ["কষা", "kosha", "murgi"]) {
    await b.search.fill(word);
    await expect(b.dishes.getByText(dishName("chicken-kosha", appLocale)), word).toBeVisible();
    await expect(b.dishes.getByText(dishName("papad", appLocale))).toHaveCount(0);
  }
  await b.search.fill("pizza");
  await expect(b.dishes.getByText(t.dishes.none)).toBeVisible();
  await b.dishes.getByRole("button", { name: t.dishes.clear }).click();
  await b.dishes.getByRole("radio", { name: t.dishes.nonveg, exact: true }).click();
  await expect(b.dishes.getByText(dishName("papad", appLocale))).toHaveCount(0);
  await shot(page, info, "builder-dishes");
  await b.dishes.getByRole("radio", { name: t.dishes.all, exact: true }).click();

  await b.add("mutton-kosha", "chicken-kosha", "papad", "white-rice");
  await expect(b.rows).toHaveCount(4);
  await b.guests.fill("১২০");
  await expect(b.guests).toHaveValue("120");
  await expect(b.status).toHaveText(t.save.keptHere);

  // Remove, undo, replace.
  await b.button(t.editor.remove, "papad").click();
  await expect(b.rows).toHaveCount(3);
  await page.getByRole("button", { name: t.editor.undo }).click();
  await expect(b.rows).toHaveCount(4);
  await b.button(t.editor.replace, "papad").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("searchbox").fill("salad");
  await dialog.getByRole("button", { name: `${t.replace.choose}: ${dishName("salad", appLocale)}` }).click();
  await expect(b.button(t.editor.remove, "salad")).toBeVisible();
  await expect(b.button(t.editor.remove, "papad")).toHaveCount(0);

  // Kept across a reload, without an account.
  await page.reload();
  await expect(b.rows).toHaveCount(4);
  await expect(page.getByText(t.save.restored)).toBeVisible();
  await page.getByRole("textbox", { name: t.menu.name }).fill("Boubhat");
  await shot(page, info, "builder-menu");

  // Nothing is lost by signing up.
  await page.getByRole("button", { name: t.save.save, exact: true }).filter({ visible: true }).click();
  await expect(page.getByRole("dialog", { name: t.signInDialog.title })).toBeVisible();
  await shot(page, info, "builder-sign-in");
  await page.getByRole("dialog").getByRole("button", { name: t.signInDialog.register }).click();
  await expect(page).toHaveURL(/\/register/);
  await registerCustomer(page, appLocale);
  await expect(page.getByText(t.list.waitingTitle)).toBeVisible();
  await shot(page, info, "account-home");
  await page.getByRole("link", { name: t.list.waitingOpen }).click();
  await expect(b.status).toHaveText(t.save.saved);
  await expect(page).toHaveURL(/\/build\/menu\/[a-f0-9]{24}$/);
  await expect(b.rows).toHaveCount(4);

  // From here on it saves by itself.
  await b.guests.fill("150");
  await expect(b.status).not.toHaveText(t.save.saved);
  await expect(b.status).toHaveText(t.save.saved);
  await page.reload();
  await expect(b.guests).toHaveValue("150");

  await page.goto(`/${appLocale}/account/menus`);
  const card = page.getByRole("listitem").filter({ hasText: "Boubhat" });
  await card.getByRole("button", { name: t.list.duplicate }).click();
  await expect(page.getByRole("heading", { name: "Boubhat (2)" })).toBeVisible();
  await card.first().getByRole("button", { name: t.list.rename }).click();
  await page.getByRole("dialog").getByRole("textbox").fill("Aiburobhat");
  await page.getByRole("dialog").getByRole("button", { name: t.list.rename }).click();
  await expect(page.getByRole("heading", { name: "Aiburobhat" })).toBeVisible();
  await shot(page, info, "account-menus");

  // A private link shows the dishes to somebody without an account, and stops when it is stopped (MB-07).
  const share = appLocale === "bn" ? share_bn : share_en;
  await page.getByRole("link", { name: `${t.share.button}: Aiburobhat` }).click();
  await page.getByRole("button", { name: share.create }).click();
  const url = await page.getByRole("textbox", { name: share.link }).inputValue();
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0, { timeout: 15_000 }); // half faded, it has no contrast
  await shot(page, info, "account-menu-share");
  const guest = await (await page.context().browser()!.newContext({ viewport: page.viewportSize() })).newPage();
  await ownAddress(guest);
  await guest.goto(url);
  await expect(guest.getByText(dishName("mutton-kosha", appLocale))).toBeVisible();
  await expect(guest.getByText("₹")).toHaveCount(0);
  await shot(guest, info, "shared-menu");
  await page.getByRole("button", { name: new RegExp(share.stopNamed.split("{date}").map((x) => x.trim()).filter(Boolean)[0]!) }).first().click();
  await page.getByRole("alertdialog").getByRole("button", { name: share.stop }).click();
  await expect(page.getByText(share.state.revoked)).toBeVisible();
  await guest.reload();
  await expect(guest.getByRole("heading", { name: share.gone.title })).toBeVisible();
  await guest.context().close();

  await page.goto(`/${appLocale}/account/menus`);
  await page.getByRole("link", { name: `${t.list.card}: Aiburobhat` }).click();
  await expect(page.getByText(dishName("white-rice", appLocale)).first()).toBeVisible();
  await page.goto(`/${appLocale}/account/menus`);
  await card.filter({ hasText: "Boubhat" }).first().getByRole("button", { name: t.list.delete }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: t.list.delete }).click();
  await expect(page.getByRole("heading", { name: /^Boubhat/ })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Aiburobhat" })).toBeVisible();
});

test("dishes move by dragging, by buttons and by keyboard (MB-03)", async ({ page, gotoLocale, appLocale }, info) => {
  await gotoLocale("/build/menu");
  const b = builderPage(page, appLocale);
  const { t } = b;
  await b.show("plan");
  await b.menu.getByRole("button", { name: new RegExp(`^${t.start.use}`) }).first().click();
  await expect(b.rows).toHaveCount(19);
  await shot(page, info, "builder-ready-menu");

  const name = (slug: string) => dishName(slug, appLocale);
  const start = await b.order();
  expect(start.slice(0, 3)).toEqual([name("coffee"), name("fuchka"), name("chilli-baby-corn")]);

  const handle = (slug: string) => b.button(t.editor.move, slug);
  await handle("coffee").press("ArrowDown");
  await expect.poll(() => b.order().then((o) => o.slice(0, 2))).toEqual([name("fuchka"), name("coffee")]);

  if (info.project.use.viewport!.width < 1024) await handle("coffee").click(); // the buttons open under the row
  await b.button(t.editor.up, "coffee").filter({ visible: true }).click();
  await expect.poll(() => b.order().then((o) => o.slice(0, 2))).toEqual([name("coffee"), name("fuchka")]);

  // After the rows have settled, and away from the edges, where the page scrolls along with the row.
  // In this order: hover() may scroll the page back.
  for (const slug of ["fuchka", "chilli-baby-corn", "coffee"]) await handle(slug).hover();
  await handle("coffee").evaluate((el) => el.scrollIntoView({ block: "center" }));
  const from = (await handle("coffee").boundingBox())!;
  const to = (await handle("chilli-baby-corn").boundingBox())!;
  await page.mouse.move(from.x + 20, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(from.x + 22, from.y + 40, { steps: 4 });
  await page.mouse.move(to.x + 20, to.y + to.height + 6, { steps: 8 });
  await page.screenshot({ path: `e2e/.screenshots/builder-dragging-${info.project.name}.png` });
  await page.mouse.up();
  await expect.poll(() => b.order().then((o) => o.slice(0, 3))).toEqual([name("fuchka"), name("chilli-baby-corn"), name("coffee")]);

  // One of three breads is chosen; the meat and the paneer beside it are both served.
  await b.menu.getByRole("button", { name: name("puri"), exact: true }).click();
  await expect(b.menu.getByRole("button", { name: name("puri"), exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(b.menu.getByRole("button", { name: name("baby-naan"), exact: true })).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: t.preview.open }).click();
  const preview = page.getByRole("dialog");
  await expect(preview.getByText(name("puri"))).toBeVisible();
  await expect(preview.getByText(name("baby-naan"))).toHaveCount(0);
  await shot(page, info, "builder-preview");
});

test("a finger can drag a dish at 360 px", async ({ browser, appLocale }, info) => {
  test.skip(info.project.name !== `${appLocale}-360`, "the phone size");
  const context = await browser.newContext({ viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true, baseURL: info.project.use.baseURL });
  const page = await context.newPage();
  await ownAddress(page);
  await page.goto(`/${appLocale}/build/menu?dishes=papad,white-rice,mutton-kosha`);
  const b = builderPage(page, appLocale);
  await expect(b.rows).toHaveCount(3);
  // Three categories, three sections: a drag also takes a dish into another section.
  const before = await b.order();
  const handles = b.menu.locator("[data-slot-key] button[aria-expanded]");
  await handles.nth(0).evaluate((el) => el.scrollIntoView({ block: "center" }));
  const from = (await handles.nth(0).boundingBox())!;
  const to = (await handles.nth(1).boundingBox())!;
  const cdp = await context.newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", y?: number) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: y === undefined ? [] : [{ x: from.x + 20, y }] });
  await touch("touchStart", from.y + 20);
  for (let step = 1; step <= 10; step++) await touch("touchMove", from.y + 20 + ((to.y + to.height + 4 - from.y - 20) * step) / 10);
  await touch("touchEnd");
  await expect.poll(() => b.order()).toEqual([before[1], before[0], before[2]]);
  await context.close();
});

test("catering on its own is kept as a draft (PKG-02)", async ({ page, appLocale }, info) => {
  await registerCustomer(page, appLocale);
  await page.goto(`/${appLocale}/build/catering?template=bengali-wedding-catering`);
  const b = builderPage(page, appLocale);
  const { t } = b;
  await expect(b.rows).toHaveCount(19);
  await expect(b.guests).toHaveValue("800");
  const extras = page.getByRole("region", { name: t.extras.title });
  await extras.getByRole("checkbox").first().check();
  await page.getByRole("textbox", { name: t.notes.label }).fill("Nuts are a problem");
  await page.getByRole("textbox", { name: t.catering.name }).fill("Annaprashan");
  await page.getByLabel(t.basics.eventDate).click();
  await page.getByRole("grid").getByRole("button", { disabled: false }).last().click();
  await expect(b.status).toHaveText(t.save.notSaved);
  await page.getByRole("button", { name: t.save.save, exact: true }).filter({ visible: true }).click();
  await expect(b.status).toHaveText(t.save.saved);
  await shot(page, info, "builder-catering");
  await page.reload();
  await expect(page.getByRole("textbox", { name: t.notes.label })).toHaveValue("Nuts are a problem");
  await expect(extras.getByRole("checkbox").first()).toBeChecked();
  await page.goto(`/${appLocale}/account/events`);
  await expect(page.getByRole("heading", { name: "Annaprashan" })).toBeVisible();
  await shot(page, info, "account-plans");

  // Another customer cannot open it (SEC-02).
  const href = await page.getByRole("link", { name: "Annaprashan", exact: true }).getAttribute("href");
  const stranger = await (await page.context().browser()!.newContext()).newPage();
  await ownAddress(stranger);
  await registerCustomer(stranger, appLocale);
  await stranger.goto(new URL(href!, page.url()).href);
  await expect(stranger.getByRole("textbox", { name: t.notes.label })).toHaveCount(0);
  await stranger.context().close();
});

test("no connection: nothing is lost and it saves by itself afterwards (MB-06)", async ({ page, appLocale, consoleErrors }, info) => {
  test.skip(!info.project.name.endsWith("-360"), "the same at every size");
  await registerCustomer(page, appLocale);
  await page.goto(`/${appLocale}/build/menu?dishes=papad,white-rice`);
  const b = builderPage(page, appLocale);
  const { t } = b;
  await page.getByRole("button", { name: t.save.save, exact: true }).filter({ visible: true }).click();
  await expect(b.status).toHaveText(t.save.saved);
  await page.context().setOffline(true);
  await b.guests.fill("90");
  await expect(page.getByText(t.save.offline)).toBeVisible();
  await expect(b.status).toHaveText(t.save.keptHere);
  await page.context().setOffline(false);
  await expect(b.status).toHaveText(t.save.saved);
  // The browser itself reports the request that could not leave.
  const others = consoleErrors.filter((e) => !e.text.includes("ERR_INTERNET_DISCONNECTED"));
  consoleErrors.splice(0, consoleErrors.length, ...others);
  await page.reload();
  await expect(b.guests).toHaveValue("90");
});
