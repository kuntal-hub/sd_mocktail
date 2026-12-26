import type { Browser, Page } from "@playwright/test";
import booking_bn from "../../messages/bn/booking.json";
import enquiry_bn from "../../messages/bn/enquiry.json";
import payment_bn from "../../messages/bn/payment.json";
import quotation_bn from "../../messages/bn/quotation.json";
import referral_bn from "../../messages/bn/referral.json";
import booking_en from "../../messages/en/booking.json";
import enquiry_en from "../../messages/en/enquiry.json";
import payment_en from "../../messages/en/payment.json";
import quotation_en from "../../messages/en/quotation.json";
import referral_en from "../../messages/en/referral.json";
import { ownAddress, registerCustomer, signInOwner, uniqueEmail } from "../helpers/accounts";
import { type AppLocale, expect, test } from "../helpers/fixtures";
import { shot } from "../helpers/screens";

/** Money between customer and owner in the browser: J-03, J-04, receipts, refunds and referrals. */
const texts = (locale: AppLocale) =>
  locale === "bn"
    ? { booking: booking_bn, enquiry: enquiry_bn, payment: payment_bn, quotation: quotation_bn, referral: referral_bn }
    : { booking: booking_en, enquiry: enquiry_en, payment: payment_en, quotation: quotation_en, referral: referral_en };

const pill = (page: Page, text: string) => page.locator("[data-slot=status-pill]").filter({ visible: true, hasText: text }).first();
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" }).filter({ visible: true });
const amountIn = (page: Page, text: string) => page.getByText(text, { exact: true }).filter({ visible: true }).first();
const phoneNumber = () => "98" + String(Math.floor(10_000_000 + Math.random() * 89_999_999));

async function decide(page: Page, name: string | RegExp, answer: string, words?: string) {
  await button(page, name).first().click();
  const box = page.getByRole("alertdialog");
  if (words) await box.getByRole("textbox").fill(words);
  await box.getByRole("button", { name: answer, exact: true }).click();
  await expect(box).toHaveCount(0);
}
async function choose(page: Page, label: string, option: string) {
  await page.getByRole("combobox", { name: label }).filter({ visible: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}
async function person(browser: Browser): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await ownAddress(page);
  return page;
}

/** The owner offers a price for what the customer asked, and the customer accepts it. */
async function offerAndAccept(owner: Page, page: Page, t: ReturnType<typeof texts>, bookingUrl: string, start: string, price: string) {
  await button(owner, start).first().click();
  await expect(owner).toHaveURL(/\/admin\/quotations\/[0-9a-f]{24}$/);
  if (start === "Prepare a quotation") {
    // Another spec of a full run may leave an offer behind that applies by itself.
    await owner.getByLabel("Leave out the automatic offer").check();
    await button(owner, "Add a line").click();
    await owner.getByLabel("Name in English").first().fill("Entrance gate with lights");
    await owner.getByLabel("Name in Bengali").first().fill("আলোকসজ্জিত প্রবেশদ্বার");
  } else {
    await expect(owner.getByRole("textbox", { name: "Guests", exact: true })).toHaveValue("140");
  }
  await owner.getByRole("textbox", { name: "Price", exact: true }).last().fill(price);
  await expect(button(owner, "Send to the customer")).toBeEnabled();
  await decide(owner, "Send to the customer", "Send the quotation");
  await expect(owner.getByRole("heading", { name: "Your figures" })).toBeVisible();
  await page.goto(`${bookingUrl}/quotation`);
  await decide(page, t.quotation.answer.accept, t.quotation.answer.accept);
}

/** A customer whose price of ₹30,000 is accepted and whose advance of ₹9,000 is still open. */
async function acceptedBooking(page: Page, browser: Browser, locale: AppLocale) {
  const t = texts(locale);
  await ownAddress(page);
  const email = await registerCustomer(page, locale);
  await page.goto(`/${locale}/quote?event=wedding&category=decoration`);
  await page.getByLabel(t.enquiry.quote.guests).fill("100");
  await page.getByLabel(t.enquiry.quote.place).fill(locale === "bn" ? "হাওড়া" : "Howrah");
  await page.getByLabel(t.enquiry.quote.name).fill("Ananya Test");
  await page.getByLabel(t.enquiry.quote.phone).fill(phoneNumber());
  await page.waitForTimeout(2600); // a person needs at least this long (MIN_FILL_MS)
  await page.getByRole("button", { name: t.enquiry.quote.send }).click();
  await expect(page.getByRole("heading", { name: t.enquiry.quote.doneTitle })).toBeVisible();
  await page.goto(`/${locale}/account/bookings`);
  await page.locator('main a[href*="/account/bookings/"]').filter({ visible: true }).first().click();
  await expect(page.getByRole("heading", { name: t.booking.timeline })).toBeVisible();
  const bookingUrl = page.url();

  const owner = await person(browser);
  await signInOwner(owner);
  await owner.goto(`/admin/search?q=${encodeURIComponent(email)}`);
  await owner.getByRole("link", { name: /Ananya Test,/ }).filter({ visible: true }).first().click();
  await expect(pill(owner, "Under review")).toBeVisible();
  const caseUrl = owner.url();
  await offerAndAccept(owner, page, t, bookingUrl, "Prepare a quotation", "30000");
  await owner.goto(caseUrl);
  await expect(pill(owner, "Awaiting advance")).toBeVisible();
  return { t, owner, caseUrl, bookingUrl, email };
}

test("an advance by UPI, then a cancellation with a partial refund (J-04)", async ({ page, appLocale, browser }, info) => {
  test.setTimeout(420_000);
  const { t, owner, caseUrl, bookingUrl } = await acceptedBooking(page, browser, appLocale);
  const reference = `4${Date.now()}`;

  // "I have paid" is a message with a reference and a screenshot. It changes nothing yet.
  await page.goto(`${bookingUrl}/payments`);
  await expect(page.getByRole("img", { name: t.payment.upi.qr.replace("{amount}", "₹9,000") })).toBeVisible();
  await expect(page.getByRole("textbox", { name: t.payment.paid.amount })).toHaveValue("9,000");
  await button(page, t.payment.paid.send).click();
  await expect(page.getByLabel(t.payment.paid.reference)).toHaveAttribute("aria-invalid", "true");
  await page.getByLabel(t.payment.paid.reference).fill(reference);
  await page.locator('input[type="file"]').setInputFiles({ name: "upi.png", mimeType: "image/png", buffer: await page.screenshot() });
  await expect(page.getByText(t.payment.paid.ready.replace("{name}", "upi.png"))).toBeVisible();
  await shot(page, info, "payments-upi");
  await button(page, t.payment.paid.send).click();
  await expect(page.getByText(t.payment.paid.sent)).toBeVisible();
  await expect(pill(page, t.payment.status.awaiting_verification)).toBeVisible();
  await expect(page.getByText(t.payment.waiting.replace("{amount}", "₹9,000"))).toBeVisible();
  await expect(page.getByRole("link", { name: /REC|RCP|SDR/ })).toHaveCount(0);
  await shot(page, info, "payments-waiting");

  await owner.goto(caseUrl);
  await expect(pill(owner, "Awaiting advance"), "an unverified payment changes nothing").toBeVisible();
  await shot(owner, info, "admin-payment-to-check");
  await owner.goto("/admin/payments?view=check");
  await shot(owner, info, "admin-payments-check");
  await owner.goto(caseUrl);
  await button(owner, /^Verify /).click();
  await expect(pill(owner, "Confirmed")).toBeVisible();
  await owner.goto(`/admin/payments?q=${reference}`);
  await expect(pill(owner, "Verified")).toBeVisible();
  await owner.goto("/admin/payments?view=due");
  await shot(owner, info, "admin-payments-due");

  // Now there is a receipt, in the customer's language, and the rest can be paid.
  await page.goto(`${bookingUrl}/payments`);
  await expect(pill(page, t.payment.status.verified)).toBeVisible();
  await expect(amountIn(page, "₹21,000")).toBeVisible();
  const receipt = await page.getByRole("link", { name: t.payment.list.receiptNamed.split("{number}")[0]! }).first().getAttribute("href");
  await page.goto(receipt!);
  await expect(page.getByText("₹9,000").first()).toBeVisible();
  await expect(page.getByText(reference)).toBeVisible();
  await shot(page, info, "receipt");
  await page.goto(`/${appLocale}/account`);
  await shot(page, info, "account-home-payments");

  // The customer cancels; the owner keeps ₹2,000 and sends ₹7,000 back in two parts.
  await page.goto(bookingUrl);
  await decide(page, t.booking.cancel.ask, t.booking.cancel.ask, appLocale === "bn" ? "তারিখ বদলে গেছে।" : "The date has changed.");
  await owner.goto(caseUrl);
  await button(owner, "Cancel the booking").click();
  await owner.getByLabel("Cancellation charge").fill("2000");
  await owner.getByLabel("Message to the customer").fill(appLocale === "bn" ? "আবার দেখা হবে।" : "We hope to see you another time.");
  await button(owner, "Cancel the booking").click();
  await expect(pill(owner, "Refund pending")).toBeVisible();
  await page.goto(`${bookingUrl}/payments`);
  await expect(page.getByText(t.payment.refundPending)).toBeVisible();
  await expect(amountIn(page, "₹7,000")).toBeVisible();
  await expect(button(page, t.payment.paid.send), "nothing more to pay").toHaveCount(0);
  await shot(page, info, "payments-refund-due");

  const refund = async (amount: string) => {
    const form = owner.locator("form").filter({ has: button(owner, "Record refund") });
    await form.getByLabel("Amount sent back").fill(amount);
    await choose(owner, "How it was paid", "UPI");
    await form.getByLabel("Reason").fill(appLocale === "bn" ? "বাতিলের পরে ফেরত" : "Refund after cancelling");
    await button(owner, "Record refund").click();
  };
  await owner.goto(caseUrl);
  await refund("8000");
  await expect(owner.getByLabel("Amount sent back"), "never more than is owed").toHaveAttribute("aria-invalid", "true");
  await shot(owner, info, "admin-refund");
  await refund("3000");
  await expect(owner.getByText("You owe the customer ₹4,000.")).toBeVisible();
  await expect(pill(owner, "Refund pending")).toBeVisible();
  await refund("4000");
  await expect(pill(owner, "Refunded")).toBeVisible();
  await page.goto(`${bookingUrl}/payments`);
  await expect(page.getByText(t.payment.refundDone)).toBeVisible();
  await shot(page, info, "payments-refunded");
});

test("more guests after the booking is confirmed (J-03)", async ({ page, appLocale, browser }, info) => {
  test.setTimeout(420_000);
  const { t, owner, caseUrl, bookingUrl } = await acceptedBooking(page, browser, appLocale);
  await owner.getByLabel("Amount received").fill("9000");
  await choose(owner, "How it was paid", "Cash");
  await button(owner, "Record verified payment").click();
  await expect(pill(owner, "Confirmed")).toBeVisible();
  const first = owner.locator('a[href^="/admin/quotations/"]').filter({ visible: true }).first();
  const oldQuotation = (await first.getAttribute("href"))!;

  await page.goto(bookingUrl);
  await choose(page, t.booking.changes.kind, t.booking.changes.kinds.guest_count);
  await page.getByLabel(t.booking.changes.guests).fill("140");
  await page.getByLabel(t.booking.changes.note).fill(appLocale === "bn" ? "আরও চল্লিশ জন আসবেন।" : "Forty more people will come.");
  await button(page, t.booking.changes.send).click();
  await expect(page.getByText(t.booking.changes.statuses.open)).toBeVisible();
  await owner.goto(caseUrl);
  await offerAndAccept(owner, page, t, bookingUrl, "Offer a price for it", "36000");

  // The new price counts, what was paid stays paid, and the first agreement can still be read as it was.
  await page.goto(`${bookingUrl}/payments`);
  await expect(amountIn(page, "₹36,000")).toBeVisible();
  await expect(amountIn(page, "₹27,000")).toBeVisible();
  await owner.goto(caseUrl);
  await expect(pill(owner, "Confirmed")).toBeVisible();
  await expect(owner.getByText("Agreed: ₹36,000", { exact: false })).toBeVisible();
  await owner.getByText("Remind them to pay", { exact: true }).click();
  await shot(owner, info, "admin-booking-money");
  await owner.goto(oldQuotation.replace("/admin/quotations/", "/print/quotation/"));
  await expect(owner.locator(".quotation-paper")).toContainText("₹30,000");
  await expect(owner.locator(".quotation-paper")).not.toContainText("₹36,000");
  if (appLocale !== "en") return;

  // The owner panel is in English. The event takes place today, so every money page has figures.
  await owner.goto(caseUrl);
  await owner.getByLabel(/^Event date/).click();
  await owner.locator("[data-today=true]").getByRole("button").click();
  await choose(owner, "Done by", "Our own team");
  await button(owner, "Save event details").click();
  await expect(pill(owner, "Vendor assigned")).toBeVisible();
  for (const step of ["Preparation has started", "The event has started", "The event is completed"]) await decide(owner, step, step);
  await expect(pill(owner, "Completed")).toBeVisible();
  await owner.goto("/admin/reports/bookings");
  await expect(owner.getByText("₹36,000").filter({ visible: true }).first()).toBeVisible();
  for (const [path, name] of [
    ["/admin", "admin-dashboard-money"],
    ["/admin?period=year", "admin-dashboard-year"],
    ["/admin/payments?view=vendors", "admin-payments-vendors"],
    ["/admin/commissions", "admin-commissions"],
    ["/admin/partners", "admin-partners"],
    ["/admin/profit-loss", "admin-profit-loss"],
    ["/admin/reports", "admin-reports"],
    ["/admin/reports/monthly", "admin-report-monthly"],
    ["/admin/reports/daily", "admin-report-daily"],
    ["/admin/reports/bookings", "admin-report-bookings"],
    ["/admin/reports/services", "admin-report-services"],
    ["/admin/reports/cash-flow", "admin-report-cash-flow"],
    ["/print/report/profit-loss", "print-report"],
  ] as const) {
    await owner.goto(path);
    await expect(owner.getByRole("heading", { level: 1 }).filter({ visible: true }).first()).toBeVisible();
    await shot(owner, info, name);
  }
});

test("a code from a friend (ADM-05)", async ({ page, appLocale, browser }, info) => {
  test.setTimeout(240_000);
  const { referral: t } = texts(appLocale);
  await ownAddress(page);
  await registerCustomer(page, appLocale, uniqueEmail("customer"), phoneNumber());
  await page.goto(`/${appLocale}/account/referrals`);
  await button(page, t.getCode).click();
  const code = page.getByText(/^[A-HJ-NP-Z2-9]{6}$/);
  await expect(code).toBeVisible();
  await expect(page.getByRole("link", { name: t.whatsapp })).toHaveAttribute("href", /wa\.me|whatsapp/);
  await shot(page, info, "referrals-code");

  const friend = await person(browser);
  await registerCustomer(friend, appLocale, uniqueEmail("customer"), phoneNumber());
  await friend.goto(`/${appLocale}/account/referrals`);
  await friend.getByLabel(t.friendCode).fill("ABC");
  await button(friend, t.send).click();
  await expect(friend.getByText(t.errors.code)).toBeVisible();
  await friend.getByLabel(t.friendCode).fill((await code.textContent())!.toLowerCase());
  await button(friend, t.send).click();
  await expect(friend.getByLabel(t.friendCode)).toHaveCount(0);

  await page.reload();
  await expect(page.getByText(t.state.waiting)).toBeVisible();
  await shot(page, info, "referrals-friends");
  if (appLocale === "en") {
    const owner = await person(browser);
    await signInOwner(owner);
    await owner.goto("/admin/referrals");
    await expect(pill(owner, "Waiting for the friend’s event")).toBeVisible();
    await shot(owner, info, "admin-referrals");
  }
});
