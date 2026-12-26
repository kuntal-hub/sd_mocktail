import type { Page } from "@playwright/test";
import event_bn from "../../messages/bn/event.json";
import event_en from "../../messages/en/event.json";
import { SEED_ADD_ONS, SEED_CATEGORIES, SEED_EVENT_TYPES } from "../../src/modules/catalog/seed-data";
import { ownAddress, registerCustomer, signIn, SLOW_ON_PURPOSE } from "../helpers/accounts";
import { builderPage, fill } from "../helpers/builder";
import { type AppLocale, expect, test } from "../helpers/fixtures";
import { shot } from "../helpers/screens";

/**
 * TP-03 (§20): "Build My Own Event" from the first step to a request with a number, in both languages and
 * at every size. Amounts are tested in e2e/prices; this shared business has none.
 */
const eventText = (locale: AppLocale) => (locale === "bn" ? event_bn : event_en);
type Step = keyof typeof event_en.steps.names;
const nameIn = (list: readonly { slug: string; en: string; bn: string }[], slug: string, locale: AppLocale) => list.find((x) => x.slug === slug)![locale];

function wizard(page: Page, locale: AppLocale) {
  const t = eventText(locale);
  const b = builderPage(page, locale);
  const box = (name: string) => page.getByRole("textbox", { name: new RegExp(`^${name}`) });
  const at = (step: Step) => expect(page.getByRole("heading", { level: 2, name: t.steps.names[step], exact: true }).first()).toBeVisible();
  return {
    t,
    b,
    box,
    at,
    /** The one below the step; phones have a second one in the bar with the price. */
    next: async (step: Step) => {
      await page.getByRole("button", { name: t.continue, exact: true }).filter({ visible: true }).first().click();
      await at(step);
    },
    choose: async (label: string, option: string) => {
      await page.getByRole("combobox", { name: new RegExp(`^${label}`) }).click();
      await page.getByRole("option", { name: option, exact: true }).click();
    },
    category: (slug: string) => page.getByRole("checkbox", { name: nameIn(SEED_CATEGORIES, slug, locale), exact: true }),
    service: (slug: string) => page.getByRole("checkbox", { name: nameIn(SEED_ADD_ONS, slug, locale) }),
    send: page.getByRole("button", { name: t.send.button, exact: true }),
  };
}

/** Occasion, guests and place: all that a request needs besides what is wanted. */
async function basics(page: Page, locale: AppLocale, guests: string) {
  const w = wizard(page, locale);
  await w.choose(w.b.t.basics.eventType, nameIn(SEED_EVENT_TYPES, "wedding", locale));
  await w.b.guests.fill(guests);
  await w.box(w.t.details.place).fill("Salt Lake, Kolkata");
}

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
  await expect(page.getByText(nameIn(SEED_ADD_ONS, "mandap", appLocale), { exact: true })).toBeVisible();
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
  await expect(page.getByText("Ananya Test")).toBeVisible();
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
});
