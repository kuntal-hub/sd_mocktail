import account_bn from "../../messages/bn/account.json";
import booking_bn from "../../messages/bn/booking.json";
import site_bn from "../../messages/bn/site.json";
import account_en from "../../messages/en/account.json";
import booking_en from "../../messages/en/booking.json";
import site_en from "../../messages/en/site.json";
import { SEED_ADD_ONS, SEED_CATEGORIES } from "../../src/modules/catalog/seed-data";
import { ownAddress, registerCustomer, signIn, SLOW_ON_PURPOSE } from "../helpers/accounts";
import { fill } from "../helpers/builder";
import { basics, nameIn, wizard } from "../helpers/event";
import { expect, test } from "../helpers/fixtures";
import { shot } from "../helpers/screens";

/**
 * TP-03 (§20): "Build My Own Event" from the first step to a request with a number, in both languages and
 * at every size. Amounts are tested in e2e/prices; this shared business has none.
 */
test.beforeEach(async ({ page, consoleErrors }) => {
  test.slow();
  void consoleErrors;
  await ownAddress(page);
});

test("a guest plans an event, creates an account and sends it", async ({ page, gotoLocale, appLocale }, info) => {
  test.setTimeout(240_000);
  await gotoLocale("/build/event");
  const w = wizard(page, appLocale);
  const { t, b } = w;
  await w.at("details");
  await page.getByRole("button", { name: t.continue, exact: true }).click();
  await expect(page.getByText(t.details.needEventType)).toBeVisible();
  await expect(page.getByText(t.details.needGuests)).toBeVisible();
  await basics(page, appLocale, "300");
  await expect(page.getByText(t.details.needGuests)).toHaveCount(0);
  await w.choose(t.details.setting, t.details.settings.outdoor);
  await expect(b.status).toHaveText(b.t.save.keptHere);
  await shot(page, info, "event-1-details");

  await w.next("budget");
  await page.getByRole("radio", { name: t.budget.modes.per_person }).click();
  await page.getByRole("textbox", { name: t.budget.each }).fill("1000");
  await expect(page.getByText(fill(t.budget.total, { amount: "₹3,00,000", count: 300 }))).toBeVisible();
  await page.getByRole("checkbox", { name: t.budget.strict }).click();
  await shot(page, info, "event-2-budget");

  await w.next("services");
  for (const slug of ["catering", "decoration", "photography-videography"]) await w.category(slug).click();
  await expect(w.category("decoration")).toBeChecked();
  await shot(page, info, "event-3-services");

  await w.next("catering");
  await b.menu.getByRole("button", { name: new RegExp(`^${b.t.start.use}`) }).first().click();
  await expect(b.rows).toHaveCount(19);
  await shot(page, info, "event-4-food");

  await w.next("decoration");
  await page.getByRole("radio").first().click();
  await w.service("mandap").click();
  await shot(page, info, "event-5-decoration");

  await w.next("other");
  await expect(page.getByText(t.services.nothingToChoose)).toBeVisible();
  await shot(page, info, "event-6-other");

  // The browser's own back button goes one step back, and a reload stays where it is.
  await page.goBack();
  await w.at("decoration");
  await expect(w.service("mandap")).toBeChecked();
  await page.reload();
  await w.at("decoration");
  await expect(w.service("mandap")).toBeChecked();
  await w.next("other");

  await w.next("extras");
  await w.service("return-gifts").click();
  await shot(page, info, "event-7-extras");

  await w.next("summary");
  await page.getByRole("radiogroup", { name: fill(t.summary.need, { name: nameIn(SEED_ADD_ONS, "return-gifts", appLocale) }) }).getByRole("radio").nth(1).click();
  // Nothing has a price here, so nothing may be said to fit the budget (§14.2).
  await expect(page.getByText(t.meter.open).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByTestId("budget-meter").first()).toHaveAttribute("data-state", "open");
  await shot(page, info, "event-8-summary");

  await w.next("preview");
  await expect(page.getByRole("listitem").filter({ hasText: nameIn(SEED_ADD_ONS, "mandap", appLocale) }).filter({ visible: true }).first()).toBeVisible();
  await shot(page, info, "event-9-preview");
  await w.next("send");
  await expect(w.send).toHaveCount(0);
  await shot(page, info, "event-10-send-guest");

  await page.getByRole("button", { name: t.send.signIn }).click();
  await page.getByRole("dialog").getByRole("button", { name: b.t.signInDialog.register }).click();
  await expect(page).toHaveURL(/\/register/);
  await registerCustomer(page, appLocale);
  await page.getByRole("link", { name: b.t.list.waitingOpen }).click();
  await expect(page).toHaveURL(/\/build\/event\/[a-f0-9]{24}/, SLOW_ON_PURPOSE);
  await expect(b.status).toHaveText(b.t.save.saved);
  await w.at("send"); // the step where it was left
  await expect(page.getByRole("paragraph").filter({ hasText: "Ananya Test" })).toBeVisible();
  await shot(page, info, "event-10-send");
  const draft = page.url();

  await w.send.click();
  await expect(page).toHaveURL(/\/build\/submitted\/SD-ENQ-/, SLOW_ON_PURPOSE);
  await expect(page.getByRole("heading", { level: 1, name: t.submitted.title })).toBeVisible();
  const number = new URL(page.url()).pathname.split("/").at(-1)!;
  await expect(page.getByText(fill(t.submitted.number, { number }))).toBeVisible();
  await shot(page, info, "event-submitted");

  // The plan's old address leads to the booking, and the request is there once.
  await page.goto(draft);
  await expect(page).toHaveURL(/\/account\/bookings\/[a-f0-9]{24}$/);
  await expect(page.getByText(number).first()).toBeVisible();
});

test("nothing is lost without a connection or a session, and a double tap asks once", async ({ page, gotoLocale, appLocale, consoleErrors }, info) => {
  test.skip(!["en-1440", "bn-360"].includes(info.project.name), "the same rules at every size");
  test.setTimeout(240_000);
  const email = await registerCustomer(page, appLocale);
  await gotoLocale("/build/event");
  const w = wizard(page, appLocale);
  const { t, b } = w;
  await basics(page, appLocale, "50");
  await expect(b.status).toHaveText(b.t.save.saved); // without pressing anything (BME-01)
  await expect(page).toHaveURL(/\/build\/event\/[a-f0-9]{24}/);

  await page.context().setOffline(true);
  await b.guests.fill("60");
  await expect(page.getByText(b.t.save.offline)).toBeVisible();
  await expect(b.status).not.toHaveText(b.t.save.saved);
  await page.context().setOffline(false);
  await expect(b.status).toHaveText(b.t.save.saved);
  await expect(b.guests).toHaveValue("60");

  // The session ends in the middle of the work.
  await w.next("budget");
  await w.next("services");
  await expect(b.status).toHaveText(b.t.save.saved);
  await page.context().clearCookies();
  await w.category("decoration").click();
  await expect(page.getByText(b.t.save.signedOut)).toBeVisible();
  await signIn(page, appLocale, email);
  await expect(page).toHaveURL(new RegExp(`/${appLocale}/account$`), SLOW_ON_PURPOSE);
  await page.getByRole("link", { name: b.t.list.waitingOpen }).click();
  await expect(b.status).toHaveText(b.t.save.saved);
  await w.at("services");
  await expect(w.category("decoration")).toBeChecked();

  for (const step of ["decoration", "extras", "summary", "preview", "send"] as const) await w.next(step);
  await w.send.dblclick();
  await expect(page).toHaveURL(/\/build\/submitted\/SD-ENQ-/, SLOW_ON_PURPOSE);
  await expect(page.getByRole("heading", { level: 1, name: t.submitted.title })).toBeVisible();
  await page.goto(`/${appLocale}/account/bookings`);
  await expect(page.locator('a[href*="/account/bookings/"]').filter({ visible: true })).toHaveCount(1);
  // The browser reports requests that found no connection; that was the test.
  consoleErrors.splice(0, consoleErrors.length, ...consoleErrors.filter((e) => !/ERR_INTERNET_DISCONNECTED|Failed to fetch/.test(e.text)));
});

test("one service on its own, and catering on its own, are sent the same way (BME-07)", async ({ page, gotoLocale, appLocale }, info) => {
  test.setTimeout(180_000);
  await registerCustomer(page, appLocale);
  await gotoLocale("/build/service/decoration");
  const w = wizard(page, appLocale);
  await expect(page.getByTestId("missing-to-send")).toBeVisible();
  await w.service("stage-decoration").click();
  await basics(page, appLocale, "100");
  await expect(w.b.status).toHaveText(w.b.t.save.saved);
  await shot(page, info, "service-builder");
  await w.send.click();
  await expect(page).toHaveURL(/\/build\/submitted\/SD-ENQ-/, SLOW_ON_PURPOSE);

  await gotoLocale("/build/catering");
  await w.b.menu.getByRole("button", { name: new RegExp(`^${w.b.t.start.use}`) }).first().click();
  await basics(page, appLocale, "500");
  await shot(page, info, "catering-send");
  await w.send.click();
  await expect(page).toHaveURL(/\/build\/submitted\/SD-ENQ-/, SLOW_ON_PURPOSE);

  // The account now begins with these two requests, and a booking shows what was asked for.
  await gotoLocale("/account");
  await expect(page.locator('a[href*="/account/bookings/"]').filter({ visible: true }).first()).toBeVisible();
  await shot(page, info, "account-with-requests");
  await page.locator('a[href*="/account/bookings/"]').filter({ visible: true }).first().click();
  await expect(page.getByRole("heading", { name: (appLocale === "bn" ? booking_bn : booking_en).request.title })).toBeVisible();
  await shot(page, info, "account-booking-request");});

test("a budget is divided and compared, and the panel leads everywhere (CUS-04, CUS-05, CUS-11)", async ({ page, gotoLocale, appLocale }, info) => {
  test.setTimeout(240_000);
  const { t } = wizard(page, appLocale);
  const a = appLocale === "bn" ? account_bn : account_en;
  await registerCustomer(page, appLocale);
  // Someone new sees how to begin, not a page of zeros.
  await expect(page.getByRole("heading", { level: 2, name: a.dashboard.planEvent })).toBeVisible();
  await expect(page.getByText(a.dashboard.waiting)).toHaveCount(0);
  await shot(page, info, "account-start");
  await gotoLocale("/account/budget");
  await expect(page.getByText(t.planner.emptyTitle)).toBeVisible();

  await page.getByRole("link", { name: a.dashboard.planEvent }).or(page.getByRole("link", { name: t.planner.start })).filter({ visible: true }).first().click();
  const w = wizard(page, appLocale);
  await w.at("details");
  await page.getByRole("textbox", { name: t.name }).fill("Riya");
  await basics(page, appLocale, "100");
  await w.next("budget");
  await page.getByRole("radio", { name: t.budget.modes.exact }).click();
  await page.getByRole("textbox", { name: t.budget.amount, exact: true }).fill("500000");
  await w.next("services");
  await w.category("decoration").click();
  await w.category("lighting").click();
  await expect(w.b.status).toHaveText(w.b.t.save.saved);

  await gotoLocale("/account/budget");
  await expect(page.getByText(fill(t.planner.budgetIs, { amount: "₹5,00,000" }))).toBeVisible();
  await shot(page, info, "budget-list");
  await page.getByRole("link", { name: /^Riya/ }).filter({ visible: true }).click();
  await page.getByRole("textbox", { name: nameIn(SEED_CATEGORIES, "decoration", appLocale), exact: true }).fill("200000");
  await expect(page.getByText(fill(t.planner.dividedLeft, { amount: "₹3,00,000" }))).toBeVisible();
  await page.getByRole("textbox", { name: nameIn(SEED_CATEGORIES, "lighting", appLocale), exact: true }).fill("350000");
  await expect(page.getByText(fill(t.planner.dividedTooMuch, { amount: "₹50,000" }))).toBeVisible();
  await expect(w.b.status).toHaveText(w.b.t.save.saved);
  await shot(page, info, "budget-planner");
  await page.reload();
  await expect(page.getByRole("textbox", { name: nameIn(SEED_CATEGORIES, "lighting", appLocale), exact: true })).toHaveValue("3,50,000");

  for (const path of ["", "/events", "/saved", "/services", "/packages", "/gallery"]) {
    await gotoLocale(`/account${path}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await shot(page, info, `account${path.replace("/", "-") || "-home"}`);
  }
  // A private link shows the plan and no money.
  await gotoLocale("/account/events");
  await page.getByRole("link", { name: `${w.b.t.share.button}: Riya` }).click();
  await expect(page.getByRole("heading", { level: 1, name: t.share.title })).toBeVisible();
  await expect(page.locator("article").getByText("Salt Lake, Kolkata")).toBeVisible();
  await expect(page.locator("article")).not.toContainText("₹");
  await shot(page, info, "event-share");
  await gotoLocale("/account/services");
  await page.getByRole("link", { name: nameIn(SEED_CATEGORIES, "lighting", appLocale), exact: true }).click();
  await expect(page).toHaveURL(/\/build\/service\/lighting$/);
});

test("a theme leads into the plan (THM-03)", async ({ page, gotoLocale, appLocale }, info) => {
  test.skip(!info.project.name.endsWith("-360"), "the same at every size");
  await gotoLocale("/themes/royal");
  await page.getByRole("link", { name: appLocale === "bn" ? site_bn.themes.use : site_en.themes.use }).click();
  await expect(page).toHaveURL(/\/build\/event\?theme=royal/);
  const w = wizard(page, appLocale);
  await basics(page, appLocale, "80");
  await w.next("budget");
  await w.next("services");
  await expect(w.category("decoration")).toBeChecked();
  await w.next("decoration");
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(1);
});
