import designs_bn from "../../messages/bn/designs.json";
import family_bn from "../../messages/bn/family.json";
import guests_bn from "../../messages/bn/guests.json";
import designs_en from "../../messages/en/designs.json";
import family_en from "../../messages/en/family.json";
import guests_en from "../../messages/en/guests.json";
import { ownAddress, registerCustomer, signInOwner, uniqueEmail } from "../helpers/accounts";
import { basics, wizard } from "../helpers/event";
import { type AppLocale, expect, test } from "../helpers/fixtures";
import { shot } from "../helpers/screens";

/** §14.6 and §14.11 on screen: a plan, its guests, a guest who answers without an account, and family that joins. */
const texts = (locale: AppLocale) => (locale === "bn" ? { g: guests_bn, f: family_bn } : { g: guests_en, f: family_en });
const designs = (locale: AppLocale) => (locale === "bn" ? designs_bn : designs_en);

test("the owner's list of steps", async ({ page, appLocale }, info) => {
  test.skip(appLocale === "bn", "the owner panel is in English");
  await ownAddress(page);
  await signInOwner(page);
  await page.goto("/admin/settings/timeline");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await shot(page, info, "admin-timeline");
});

test("guests answer by a private link, and family joins with the rights and tasks it was given", async ({ page, browser, appLocale }, info) => {
  test.setTimeout(180_000);
  page.setDefaultTimeout(20_000);
  const { g, f } = texts(appLocale);
  await ownAddress(page);
  await registerCustomer(page, appLocale);
  await page.goto(`/${appLocale}/build/event`);
  await basics(page, appLocale, "120");
  await expect(page).toHaveURL(/\/build\/event\/[a-f0-9]{24}$/, { timeout: 20_000 });
  await expect(page.getByText(wizard(page, appLocale).b.t.save.saved, { exact: false }).filter({ visible: true }).first()).toBeVisible();
  const eventId = page.url().split("/").at(-1)!;
  const hub = `/${appLocale}/account/events/${eventId}`;

  await page.goto(`/${appLocale}/account/events`);
  await page.getByRole("link", { name: new RegExp(`^${f.lists.open}`) }).click();
  await expect(page).toHaveURL(new RegExp(`${hub}$`));
  await shot(page, info, "event-overview");

  // --- the guest list
  await page.getByRole("link", { name: f.tabs.guests, exact: true }).click();
  await expect(page.getByRole("heading", { name: g.emptyTitle })).toBeVisible();
  await shot(page, info, "event-guests-empty");
  await page.getByRole("button", { name: g.paste.open }).click();
  await page.getByLabel(g.paste.label).fill("Mitra family, 98300 12345, Neighbours, 4\nAnik Sen\nBad line, 98300");
  await page.getByRole("button", { name: g.paste.check }).click();
  await page.getByRole("dialog").getByRole("button", { name: /2/ }).click();
  await expect(page.getByRole("dialog").getByRole("status")).toContainText("2");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "Mitra family" })).toBeVisible();

  await page.getByRole("button", { name: `${g.link.send}: Mitra family` }).click();
  const link = await page.getByLabel(g.link.field).inputValue();
  expect(link).toMatch(/\/r\/[A-Za-z0-9_-]{43}$/);
  await shot(page, info, "event-guest-link");
  await page.keyboard.press("Escape");
  await expect(page.getByText(g.status.link_shared, { exact: true })).toBeVisible();

  // --- the guest, without an account
  const guest = await (await browser.newContext({ viewport: info.project.use.viewport })).newPage();
  guest.setDefaultTimeout(20_000);
  await ownAddress(guest);
  await guest.goto(link);
  await expect(guest.getByText("Mitra family")).toBeVisible();
  await shot(guest, info, "guest-reply");
  await guest.getByRole("button", { name: g.page.send }).click(); // nothing chosen yet
  await expect(guest.getByRole("alert").first()).toBeVisible();
  await guest.getByRole("radio", { name: g.page.yes }).click();
  await guest.getByLabel(g.page.count).fill("3");
  await guest.getByRole("radio", { name: g.reply.foods.veg, exact: true }).click();
  await guest.getByRole("button", { name: g.page.send }).click();
  await expect(guest.getByText(g.page.thanksYes)).toBeVisible();
  await shot(guest, info, "guest-replied");

  // --- one link for invitations
  await page.getByRole("button", { name: g.invitation.make }).click();
  const shared = await page.getByLabel(g.invitation.title).last().inputValue();
  await guest.goto(shared);
  await guest.getByLabel(g.page.yourName).fill("Uncle Bimal");
  await guest.getByRole("radio", { name: g.page.no }).click();
  await guest.getByRole("button", { name: g.page.send }).click();
  await expect(guest.getByText(g.page.thanksNo)).toBeVisible();
  expect(guest.url()).not.toBe(shared); // an address of their own
  await page.reload();
  await expect(page.getByRole("heading", { name: "Uncle Bimal" })).toBeVisible();
  await shot(page, info, "event-guests");
  await page.getByRole("link", { name: g.invitation.card }).click();
  await expect(page).toHaveURL(/\/invitations\/new\?event=/);
  await expect(page.getByRole("combobox", { name: designs(appLocale).reply.event }).or(page.getByRole("radio").first()).first()).toBeAttached();
  await shot(page, info, "invitation-with-reply-link");
  await page.goto(`${hub}/guests`);
  await page.getByRole("button", { name: /3$|3 / }).filter({ hasText: g.count.update.replace("{count}", "3") }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: g.count.update.replace("{count}", "3") }).click();
  await expect(page.getByText(g.count.same)).toBeVisible();

  // --- the family
  await page.getByRole("link", { name: f.tabs.family, exact: true }).click();
  const aunt = uniqueEmail("aunt");
  await page.getByLabel(f.invite.email).fill(aunt);
  await page.getByRole("button", { name: f.invite.send }).click();
  const invite = await page.getByLabel(f.invite.link).inputValue();
  await shot(page, info, "event-family");
  await guest.goto(invite);
  await expect(guest.getByRole("link", { name: f.inviteCard.signIn })).toBeVisible();
  await shot(guest, info, "family-invite");
  await registerCustomer(guest, appLocale, aunt);
  await guest.goto(invite);
  await guest.getByRole("button", { name: f.inviteCard.accept }).click();
  await expect(guest).toHaveURL(new RegExp(`${hub}$`));
  await guest.goto(`${hub}/guests`);
  await expect(guest.getByRole("heading", { name: "Mitra family" })).toBeVisible();
  await expect(guest.getByText(/98300 ?12345/)).toHaveCount(0); // phone numbers are for those who may change the list
  await expect(guest.getByRole("button", { name: g.add, exact: true })).toHaveCount(0);
  await guest.goto(`${hub}/family`);
  await guest.getByLabel(f.comments.label).fill("Please keep it simple");
  await guest.getByRole("button", { name: f.comments.send, exact: true }).click();
  await expect(guest.getByText("Please keep it simple").first()).toBeVisible();
  await shot(guest, info, "event-family-member");

  // --- what is to be done (§14.7)
  const plan = f.timeline;
  await page.getByRole("link", { name: f.tabs.plan, exact: true }).click();
  await expect(page.getByRole("heading", { name: plan.open })).toBeVisible();
  await page.getByRole("button", { name: plan.add, exact: true }).click();
  await page.getByLabel(plan.what).fill("Order the sweets");
  await page.getByRole("dialog").getByRole("combobox", { name: plan.who }).click();
  await page.getByRole("option", { name: "Ananya Test" }).click();
  await shot(page, info, "event-task-new");
  await page.getByRole("button", { name: plan.save }).click();
  await expect(page.getByRole("checkbox", { name: "Order the sweets" })).toBeVisible();
  await shot(page, info, "event-timeline");
  await guest.goto(`${hub}/timeline`);
  await expect(guest.getByRole("button", { name: plan.add, exact: true })).toHaveCount(0); // may comment, not plan
  await expect(guest.getByRole("checkbox").and(guest.locator(":enabled"))).toHaveCount(1); // only their own
  await guest.getByRole("checkbox", { name: "Order the sweets" }).click();
  await expect(guest.getByText(plan.doneBy.replace("{name}", "Ananya Test"))).toBeVisible();
  await shot(guest, info, "event-timeline-member");

  await page.getByRole("link", { name: f.tabs.family, exact: true }).click();
  await page.getByRole("button", { name: `${f.remove}: Ananya Test` }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: f.remove, exact: true }).click();
  await expect(page.getByText(f.none)).toBeVisible();
  await guest.goto(`${hub}/family`);
  await expect(guest.getByText("Please keep it simple")).toHaveCount(0);
  await guest.context().close();
});
