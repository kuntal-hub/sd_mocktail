import { randomBytes } from "node:crypto";
import type { Browser, Page } from "@playwright/test";
import assignment_bn from "../../messages/bn/assignment.json";
import booking_bn from "../../messages/bn/booking.json";
import enquiry_bn from "../../messages/bn/enquiry.json";
import quotation_bn from "../../messages/bn/quotation.json";
import reviews_bn from "../../messages/bn/reviews.json";
import workflow_bn from "../../messages/bn/workflow.json";
import assignment_en from "../../messages/en/assignment.json";
import booking_en from "../../messages/en/booking.json";
import enquiry_en from "../../messages/en/enquiry.json";
import share_en from "../../messages/en/share.json";
import quotation_en from "../../messages/en/quotation.json";
import reviews_en from "../../messages/en/reviews.json";
import workflow_en from "../../messages/en/workflow.json";
import { ownAddress, registerCustomer, registerVendor, signInOwner } from "../helpers/accounts";
import { type AppLocale, expect, test } from "../helpers/fixtures";
import { shot } from "../helpers/screens";

/** J-01 in the browser: a request, a vendor's price, a quotation, the answer, the advance, the day itself and the review. */
const texts = (locale: AppLocale) =>
  locale === "bn"
    ? { assignment: assignment_bn, booking: booking_bn, enquiry: enquiry_bn, quotation: quotation_bn, reviews: reviews_bn, workflow: workflow_bn }
    : { assignment: assignment_en, booking: booking_en, enquiry: enquiry_en, quotation: quotation_en, reviews: reviews_en, workflow: workflow_en };

const pill = (page: Page, text: string) => page.locator("[data-slot=status-pill]").filter({ visible: true, hasText: text });
/** A number may send only a few requests in an hour, so every test has its own. */
const phoneNumber = () => "98" + String(Math.floor(10_000_000 + Math.random() * 89_999_999));
/** Next.js keeps earlier pages hidden in the document, so only what can be seen counts. */
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" }).filter({ visible: true });
const link = (page: Page, name: string | RegExp) => page.getByRole("link", { name }).filter({ visible: true });
/** Opens a question box by its button and answers with the button of the same name. */
async function decide(page: Page, name: string, words?: string, answer = name) {
  await button(page, name).first().click();
  const box = page.getByRole("alertdialog");
  if (words) await box.getByRole("textbox").fill(words);
  await box.getByRole("button", { name: answer, exact: true }).click();
  await expect(box).toHaveCount(0);
}
/** Another spec of a full run leaves an offer behind that applies by itself; the totals here are without it. */
const noOffer = (page: Page) => page.getByLabel("Leave out the automatic offer").check();
async function person(browser: Browser): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await ownAddress(page);
  return page;
}

test("from a request to the day of the event and the review", async ({ page, appLocale, browser }, info) => {
  test.setTimeout(420_000);
  const t = texts(appLocale);
  const bn = appLocale === "bn";
  const home = `/${appLocale}`;
  const mark = randomBytes(3).toString("hex");
  await ownAddress(page);
  const email = await registerCustomer(page, appLocale);
  const vendor = await person(browser);
  const vendorEmail = await registerVendor(vendor, appLocale);

  const owner = await person(browser);
  await signInOwner(owner);
  await owner.goto(`/admin/vendors?q=${encodeURIComponent(vendorEmail)}`);
  await link(owner, "Test Flowers").click();
  await decide(owner, "Approve");
  await expect(pill(owner, "Approved")).toBeVisible();
  // Every run has a vendor of this name; they are told apart by their id.
  const vendorId = new URL(owner.url()).pathname.split("/").at(-1)!;

  // The customer asks. Nothing is there before, and the request appears at once.
  await page.goto(`${home}/account/bookings`);
  await expect(page.getByText(t.booking.empty)).toBeVisible();
  await shot(page, info, "bookings-empty");
  await page.goto(`${home}/quote?event=wedding&category=flower-decoration`);
  await page.getByLabel(t.enquiry.quote.guests).fill("120");
  await page.getByLabel(t.enquiry.quote.place).fill(bn ? "সল্ট লেক, কলকাতা" : "Salt Lake, Kolkata");
  await page.getByLabel(t.enquiry.quote.name).fill("Ananya Test");
  await page.getByLabel(t.enquiry.quote.phone).fill(phoneNumber());
  await page.waitForTimeout(2600); // a person needs at least this long (MIN_FILL_MS)
  await page.getByRole("button", { name: t.enquiry.quote.send }).click();
  await expect(page.getByRole("heading", { name: t.enquiry.quote.doneTitle })).toBeVisible();
  await page.goto(`${home}/account/bookings`);
  await page.locator('main a[href*="/account/bookings/"]').filter({ visible: true }).first().click();
  await expect(page.getByRole("heading", { name: t.booking.timeline })).toBeVisible();
  const bookingUrl = page.url();
  await shot(page, info, "booking-asked");

  // The owner finds it by the customer's email, opens it, and asks the vendor.
  await owner.goto(`/admin/search?q=${encodeURIComponent(email)}`);
  await owner.getByRole("link", { name: /Ananya Test,/ }).filter({ visible: true }).first().click();
  await expect(pill(owner, "Under review")).toBeVisible();
  const caseUrl = owner.url();
  // The customer did not fix the day; it is settled on the phone, and the reports need it at the end.
  await owner.getByLabel(/^Event date/).click();
  await owner.getByRole("button", { name: /next month/i }).click();
  await owner.getByRole("gridcell").filter({ hasText: /^15$/ }).getByRole("button").click();
  await button(owner, "Save event details").click();
  await expect(owner.getByText("Event details saved.")).toBeVisible();
  await button(owner, "Ask vendors for a price").click();
  await owner.locator(`#vendor-${vendorId}`).click();
  await owner.getByLabel("Message").fill(`Marigold and rose, please. ${mark}`);
  await shot(owner, info, "admin-ask-vendors");
  await button(owner, "Send the request").click();
  await expect(pill(owner, "New request").or(pill(owner, "Requested")).first()).toBeVisible();

  // The vendor accepts and sends a price in two lines.
  await vendor.goto(`${home}/vendor/assignments`);
  await shot(vendor, info, "vendor-assignments");
  await vendor.locator('main a[href*="/vendor/assignments/"]').filter({ visible: true }).first().click();
  await expect(vendor.getByText(mark)).toBeVisible();
  const workUrl = vendor.url();
  await decide(vendor, t.assignment.request.accept);
  await vendor.getByLabel(t.assignment.price.what).fill(bn ? "মঞ্চের ফুলের সাজ" : "Flowers for the stage");
  await vendor.getByLabel(t.assignment.price.amount).fill("9000");
  await button(vendor, t.assignment.price.add).click();
  await vendor.getByLabel(t.assignment.price.what).nth(1).fill(bn ? "গেটের ফুল" : "Flowers for the gate");
  await vendor.getByLabel(t.assignment.price.amount).nth(1).fill("3500");
  await expect(vendor.getByText("₹12,500").first()).toBeVisible();
  await shot(vendor, info, "vendor-price-form");
  await button(vendor, t.assignment.price.send).click();
  await expect(button(vendor, t.assignment.price.change)).toBeVisible();

  // The quotation: a line of the owner's own, without a price first, and a discount.
  await owner.goto(caseUrl);
  await button(owner, "Prepare a quotation").click();
  await expect(owner).toHaveURL(/\/admin\/quotations\/[0-9a-f]{24}$/);
  await noOffer(owner);
  await button(owner, "Add a line").click();
  await owner.getByLabel("Name in English").first().fill("Flower decoration of stage and gate");
  await owner.getByLabel("Name in Bengali").first().fill("মঞ্চ ও গেটের ফুলের সজ্জা");
  await expect(owner.getByRole("region", { name: "Price" }).getByText("No price yet")).toBeVisible();
  await expect(button(owner, "Send to the customer")).toBeDisabled();
  await owner.getByRole("textbox", { name: "Price", exact: true }).last().fill("20000");
  await button(owner, "Change Flower decoration of stage and gate").click();
  await owner.getByLabel("What it costs you").fill("12500");
  await expect(owner.getByText(/What is left/)).toBeVisible();
  await expect(owner.getByText("₹7,500").first()).toBeVisible();
  await owner.getByLabel("A few words to the customer").fill(bn ? "শুভেচ্ছা রইল। কোনো প্রশ্ন থাকলে জানাবেন।" : "Congratulations! Ask us anything.");
  await expect(button(owner, "Send to the customer")).toBeEnabled();
  await owner.waitForTimeout(400); // the button fades in, and half faded its text is hard to read
  await shot(owner, info, "admin-quotation-builder");
  await decide(owner, "Send to the customer", undefined, "Send the quotation");
  await expect(owner.getByRole("heading", { name: "Your figures" })).toBeVisible();
  await shot(owner, info, "admin-quotation-sent");

  // The customer reads it and asks for something else; the new one says what is different.
  await page.goto(bookingUrl);
  await shot(page, info, "booking-quotation-waiting");
  await link(page, t.booking.answerQuotation).click();
  await expect(page.getByRole("heading", { name: t.quotation.answer.title })).toBeVisible();
  await shot(page, info, "quotation");
  await button(page, t.quotation.answer.change).click();
  await button(page, t.quotation.answer.change).click();
  await expect(page.getByLabel(t.quotation.answer.changeLabel)).toHaveAttribute("aria-invalid", "true");
  await page.getByLabel(t.quotation.answer.changeLabel).fill(bn ? "একটু কম হলে ভালো হয়।" : "A little less, please.");
  await button(page, t.quotation.answer.change).click();
  await expect(pill(page, t.quotation.statuses.changes_requested)).toBeVisible();

  await owner.goto(caseUrl);
  await expect(pill(owner, "Negotiation")).toBeVisible();
  await button(owner, "Make a new revision").click();
  await owner.getByRole("combobox", { name: "A discount from you" }).click();
  await owner.getByRole("option", { name: "A percentage" }).click();
  await owner.getByLabel("Percentage", { exact: true }).fill("10");
  await expect(owner.getByText("₹18,000").first()).toBeVisible();
  await decide(owner, "Send to the customer", undefined, "Send the quotation");
  await expect(owner.getByRole("heading", { name: "Your figures" })).toBeVisible();

  await page.goto(`${bookingUrl}/quotation`);
  await expect(page.getByText("₹18,000").first()).toBeVisible();
  await shot(page, info, "quotation-differences");
  await decide(page, t.quotation.answer.accept);
  await expect(pill(page, t.quotation.statuses.accepted)).toBeVisible();

  // The owner compares, approves the cost, and writes down the money that arrived.
  await owner.goto(caseUrl);
  await shot(owner, info, "admin-booking-advance");
  await decide(owner, "Approve");
  await expect(owner.locator("#vendors").getByText("Agreed cost")).toBeVisible();
  await owner.getByLabel("Amount received").fill("5400");
  await owner.getByRole("combobox", { name: "How it was paid" }).click();
  await owner.getByRole("option", { name: "Cash" }).click();
  await button(owner, "Record verified payment").click();
  await expect(pill(owner, "Vendor assigned")).toBeVisible();
  await shot(owner, info, "admin-booking-confirmed");

  // The day itself, as the vendor reports it and the customer sees it.
  await vendor.goto(workUrl);
  await shot(vendor, info, "vendor-job");
  await decide(vendor, t.assignment.next.preparing.button);
  await decide(vendor, t.assignment.next.in_progress.button);
  await vendor.getByRole("combobox", { name: t.assignment.report.step }).click();
  await vendor.getByRole("option", { name: t.booking.steps.decoration_completed }).click();
  await vendor.getByLabel(t.assignment.report.note).fill(`PRIVATE ${mark}`);
  await button(vendor, t.assignment.report.send).click();
  await expect(vendor.getByText(t.assignment.report.sent)).toBeVisible();
  await shot(vendor, info, "vendor-job-running");
  await decide(vendor, t.assignment.next.completed.button);
  await expect(button(vendor, t.assignment.next.completed.button)).toHaveCount(0);

  await page.goto(bookingUrl);
  await expect(page.getByText(t.booking.steps.decoration_completed)).toBeVisible();
  await expect(page.getByText(t.workflow.timeline.event_day).first()).toBeVisible();
  await expect(page.getByText(mark)).toHaveCount(0);
  await shot(page, info, "booking-running");

  // Following the day: the page stays open and learns by itself what the owner adds and corrects.
  const day = t.booking.day;
  await link(page, day.open).click();
  await expect(page).toHaveURL(/\/tracker$/);
  const decorated = page.getByRole("listitem").filter({ hasText: t.booking.steps.decoration_completed });
  await expect(decorated.getByText(/\d:\d\d/)).toBeVisible();
  await expect(page.getByText(day.photos)).toHaveCount(0);
  await owner.goto(caseUrl);
  const reports = owner.locator("#day");
  await reports.locator('input[type="file"]').setInputFiles({ name: "stage.png", mimeType: "image/png", buffer: await page.screenshot() });
  await expect(reports.getByRole("img", { name: "Note, from You" })).toBeVisible({ timeout: 20_000 });
  await reports.getByRole("button", { name: "Correct: Decoration is ready, Test Flowers" }).click();
  await owner.getByRole("dialog").getByLabel("Reason").fill(`One side is missing ${mark}`);
  await owner.getByRole("dialog").getByRole("button", { name: "Save correction" }).click();
  await expect(reports.getByText(`Taken back: One side is missing ${mark}`)).toBeVisible();
  await shot(owner, info, "admin-event-day");
  await expect(page.getByRole("heading", { name: day.photos })).toBeVisible({ timeout: 25_000 });
  await expect(decorated.getByText(/\d:\d\d/)).toHaveCount(0, { timeout: 25_000 });
  await expect(page.getByText(mark)).toHaveCount(0);
  await shot(page, info, "event-tracker");
  await page.goto(`${home}/account`);
  await shot(page, info, "account-home-bookings");
  await vendor.goto(`${home}/vendor`);
  await shot(vendor, info, "vendor-home-work");

  for (const [path, name] of [
    ["/admin", "admin-dashboard"],
    ["/admin/enquiries", "admin-enquiries"],
    ["/admin/bookings?view=upcoming", "admin-bookings"],
    ["/admin/quotations?view=all", "admin-quotations"],
    ["/admin/assignments?view=all", "admin-assignments"],
    ["/admin/payments", "admin-payments"],
    ["/admin/search?q=Ananya", "admin-search"],
    ["/admin/enquiries/new", "admin-enquiry-new"],
    ["/admin/quotations/new", "admin-quotation-new"],
  ] as const) {
    await owner.goto(path);
    await expect(owner.getByRole("heading", { level: 1 }).filter({ visible: true })).toBeVisible();
    await shot(owner, info, name);
  }
  await owner.goto(caseUrl);
  await decide(owner, "The event is completed");
  await expect(pill(owner, "Completed").first()).toBeVisible();

  // The accounts: a part paid to the vendor, and a commission. The vendor sees only their own money.
  await owner.getByText("Record money to or from Test Flowers").click();
  await owner.getByRole("textbox", { name: "Amount", exact: true }).filter({ visible: true }).fill("5000");
  await owner.getByRole("combobox", { name: "How it was paid" }).filter({ visible: true }).click();
  await owner.getByRole("option", { name: "Cash" }).click();
  await button(owner, "Record vendor payment").click();
  await expect(owner.getByText("₹7,500").filter({ visible: true }).first()).toBeVisible();
  await owner.goto(caseUrl);
  await owner.getByText("Add a commission", { exact: true }).click();
  await owner.getByRole("textbox", { name: "Name", exact: true }).filter({ visible: true }).fill("Ravi, hall manager");
  await owner.getByRole("textbox", { name: "Amount", exact: true }).filter({ visible: true }).fill("500");
  await button(owner, "Save commission").click();
  await expect(owner.getByText("Ravi, hall manager").filter({ visible: true }).first()).toBeVisible();
  await shot(owner, info, "admin-booking-accounts");
  await owner.goto("/admin/reports/bookings?period=all");
  await expect(owner.getByText("₹5,000").filter({ visible: true }).first()).toBeVisible(); // 18,000 − 12,500 − 500
  await vendor.goto(`${home}/vendor/payments`);
  await expect(vendor.getByText("₹7,500").first()).toBeVisible();
  await expect(vendor.getByText("₹18,000")).toHaveCount(0);
  await shot(vendor, info, "vendor-payments");

  // The review: stars, words and a photo. Nobody else reads it before the owner has.
  const r = t.reviews;
  const stars = (label: string, n: number) => page.getByRole("group", { name: label }).locator("label").nth(n - 1).click();
  await page.goto(bookingUrl);
  await link(page, r.write).click();
  await button(page, r.send).click();
  await expect(page.getByRole("alert").filter({ hasText: /\S/ }).first()).toBeVisible();
  await stars(r.overall, 4);
  await page.getByRole("region", { name: r.perService }).locator("fieldset").first().locator("label").nth(4).click();
  await page.getByLabel(r.text).fill(`${bn ? "সবাই খুব খুশি হয়েছেন।" : "Everyone was very happy."} ${mark}`);
  await page.locator('input[type="file"]').setInputFiles({ name: "stage.png", mimeType: "image/png", buffer: await page.screenshot() });
  await expect(page.getByRole("img", { name: r.photoNumber.replace("{number}", "1") })).toBeVisible();
  await shot(page, info, "review-form");
  await button(page, r.send).click();
  await expect(page.getByText(r.status.pending)).toBeVisible();
  const visitor = await person(browser);
  await visitor.goto(`${home}/reviews`);
  await expect(visitor.getByText(mark)).toHaveCount(0);
  await owner.goto("/admin/reviews");
  const review = owner.getByRole("listitem").filter({ hasText: mark }).filter({ has: owner.getByRole("heading") });
  await shot(owner, info, "admin-reviews");
  await review.getByRole("button", { name: "Show on the website" }).click();
  await expect(review.getByText("Shown", { exact: true })).toBeVisible();
  await review.getByRole("button", { name: "Reply to" }).click();
  await owner.getByRole("dialog").getByLabel("Reply").fill("Thank you, Ananya.");
  await owner.getByRole("dialog").getByRole("button", { name: "Save reply" }).click();
  await expect(review.getByText("Thank you, Ananya.")).toBeVisible();
  await page.reload();
  await expect(page.getByText(r.status.approved)).toBeVisible();
  await expect(page.getByText("Thank you, Ananya.")).toBeVisible();
  await shot(page, info, "review-sent");
  await visitor.goto(`${home}/reviews`);
  await expect(visitor.getByText(mark).first()).toBeVisible();
  await shot(visitor, info, "reviews-public");
  await vendor.goto(`${home}/vendor/feedback`);
  await expect(vendor.getByText(mark)).toBeVisible();
  await expect(vendor.getByText("Ananya")).toHaveCount(0);
  await shot(vendor, info, "vendor-feedback");
});

test("the printed quotation and its private link", async ({ page, appLocale, browser }, info) => {
  test.setTimeout(240_000);
  const t = texts(appLocale);
  const bn = appLocale === "bn";
  const name = `Mita ${randomBytes(3).toString("hex")}`;
  await ownAddress(page);
  await signInOwner(page);

  // A guest without an account: the owner writes the request down.
  await page.goto("/admin/enquiries/new");
  await page.getByLabel("Customer’s name").fill(name);
  await page.getByLabel("Mobile number").fill(phoneNumber());
  if (bn) {
    await page.getByRole("combobox", { name: "Language of the quotation" }).click();
    await page.getByRole("option", { name: "Bengali" }).click();
  }
  await page.getByRole("combobox", { name: "Event", exact: true }).click();
  await page.getByRole("option").first().click();
  await page.getByLabel("Place").fill(bn ? "হাওড়া" : "Howrah");
  await page.getByLabel("Guests").fill("150");
  await page.getByLabel("Catering", { exact: true }).check();
  await button(page, "Save the request").click();
  await expect(page).toHaveURL(/\/admin\/bookings\/[0-9a-f]{24}$/);

  await button(page, "Prepare a quotation").click();
  await expect(page).toHaveURL(/\/admin\/quotations\/[0-9a-f]{24}$/);
  await noOffer(page);
  await button(page, "Add a line").click();
  await page.getByLabel("Name in English").first().fill("Reception stage with welcome drinks");
  await page.getByLabel("Name in Bengali").first().fill("সংবর্ধনা মঞ্চ, শ্রেষ্ঠ মিষ্টান্ন ও স্বাগত পানীয়");
  await page.getByRole("textbox", { name: "Price", exact: true }).last().fill("45000");
  await page.getByLabel("Terms in English").fill("The advance holds the date.\nThe rest is due three days before the event.");
  await page.getByLabel("Terms in Bengali").fill("অগ্রিম পেলে তারিখটি নিশ্চিত হয়।\nবাকি টাকা অনুষ্ঠানের তিন দিন আগে দিতে হবে।");
  await expect(button(page, "Send to the customer")).toBeEnabled();
  await decide(page, "Send to the customer", undefined, "Send the quotation");
  await expect(page.getByRole("heading", { name: "Give it to them" })).toBeVisible();
  const id = new URL(page.url()).pathname.split("/").at(-1)!;

  await page.goto(`/print/quotation/${id}`);
  await expect(page.locator(".quotation-paper")).toHaveAttribute("lang", appLocale);
  await expect(page.getByText("₹45,000").first()).toBeVisible();
  await shot(page, info, "quotation-print");
  await page.pdf({ path: `e2e/.screenshots/quotation-print-${info.project.name}.pdf`, preferCSSPageSize: true, printBackground: true });

  await page.goto(`/admin/quotations/${id}`);
  await button(page, share_en.create).click();
  const address = page.getByLabel(share_en.link, { exact: true });
  await expect(address).toHaveValue(/\/r\//);
  const shared = await address.inputValue();
  const guest = await person(browser);
  await guest.goto(shared);
  await expect(guest.getByText("₹45,000").first()).toBeVisible();
  await expect(guest.getByRole("button", { name: t.quotation.answer.accept })).toHaveCount(0);
  await shot(guest, info, "share-quotation");

  await page.goto(`/admin/quotations/${id}`);
  await decide(page, "They accept");
  await expect(pill(page, "Accepted").first()).toBeVisible();
});

test("a change after the price is agreed, and a cancellation with a charge", async ({ page, appLocale, browser }, info) => {
  test.setTimeout(300_000);
  const t = texts(appLocale);
  const bn = appLocale === "bn";
  const home = `/${appLocale}`;
  await ownAddress(page);
  const email = await registerCustomer(page, appLocale);
  await page.goto(`${home}/quote?event=wedding&category=decoration`);
  await page.getByLabel(t.enquiry.quote.guests).fill("100");
  await page.getByLabel(t.enquiry.quote.place).fill(bn ? "হাওড়া" : "Howrah");
  await page.getByLabel(t.enquiry.quote.name).fill("Ananya Test");
  await page.getByLabel(t.enquiry.quote.phone).fill(phoneNumber());
  await page.waitForTimeout(2600);
  await page.getByRole("button", { name: t.enquiry.quote.send }).click();
  await expect(page.getByRole("heading", { name: t.enquiry.quote.doneTitle })).toBeVisible();

  const owner = await person(browser);
  await signInOwner(owner);
  await owner.goto(`/admin/search?q=${encodeURIComponent(email)}`);
  await owner.getByRole("link", { name: /Ananya Test,/ }).filter({ visible: true }).first().click();
  await expect(pill(owner, "Under review")).toBeVisible();
  const caseUrl = owner.url();
  const offer = async (start: string, price: string) => {
    await button(owner, start).first().click();
    await expect(owner).toHaveURL(/\/admin\/quotations\/[0-9a-f]{24}$/);
    if (start === "Prepare a quotation") {
      await noOffer(owner);
      await button(owner, "Add a line").click();
      await owner.getByLabel("Name in English").first().fill("Entrance gate with lights");
      await owner.getByLabel("Name in Bengali").first().fill("আলোকসজ্জিত প্রবেশদ্বার");
    } else {
      await expect(owner.getByRole("heading", { name: "What they asked for" })).toBeVisible();
      await expect(owner.getByRole("textbox", { name: "Guests", exact: true })).toHaveValue("140");
    }
    await owner.getByRole("textbox", { name: "Price", exact: true }).last().fill(price);
    await expect(button(owner, "Send to the customer")).toBeEnabled();
    await decide(owner, "Send to the customer", undefined, "Send the quotation");
    await expect(owner.getByRole("heading", { name: "Your figures" })).toBeVisible();
  };
  await offer("Prepare a quotation", "30000");

  await page.goto(`${home}/account/bookings`);
  await page.locator('main a[href*="/account/bookings/"]').filter({ visible: true }).first().click();
  await expect(page.getByRole("heading", { name: t.booking.timeline })).toBeVisible();
  const bookingUrl = page.url();
  await page.goto(`${bookingUrl}/quotation`);
  await decide(page, t.quotation.answer.accept);
  await expect(pill(page, t.quotation.statuses.accepted)).toBeVisible();

  // A wish after the price is agreed changes nothing until its own price is accepted (IMP-07).
  await page.goto(bookingUrl);
  await page.getByRole("combobox", { name: t.booking.changes.kind }).click();
  await page.getByRole("option", { name: t.booking.changes.kinds.guest_count }).click();
  await page.getByLabel(t.booking.changes.guests).fill("140");
  await page.getByLabel(t.booking.changes.note).fill(bn ? "আরও চল্লিশ জন আসবেন।" : "Forty more people will come.");
  await button(page, t.booking.changes.send).click();
  await expect(page.getByText(t.booking.changes.statuses.open)).toBeVisible();
  await owner.goto(caseUrl);
  await expect(owner.getByRole("heading", { name: "Changes they asked for" })).toBeVisible();
  await shot(owner, info, "admin-booking-change");
  await offer("Offer a price for it", "36000");
  await page.goto(bookingUrl);
  await expect(page.getByText("₹30,000").first()).toBeVisible();
  await shot(page, info, "booking-change-priced");
  await page.goto(`${bookingUrl}/quotation`);
  await expect(page.getByText(t.quotation.changeOrder)).toBeVisible();
  await decide(page, t.quotation.answer.accept);
  await page.goto(bookingUrl);
  await expect(page.getByText("₹36,000").first()).toBeVisible();

  await decide(page, t.booking.cancel.ask, bn ? "তারিখ বদলে গেছে।" : "The date has changed.");
  await expect(page.getByText(t.booking.cancel.requested)).toBeVisible();
  await shot(page, info, "booking-cancel-asked");
  await owner.goto(caseUrl);
  await expect(owner.getByRole("heading", { name: "They want to cancel" })).toBeVisible();
  await button(owner, "Cancel the booking").click();
  await expect(owner.getByLabel("Cancellation charge")).toHaveAttribute("aria-invalid", "true"); // never assumed
  await owner.getByLabel("Cancellation charge").fill("2000");
  await owner.getByLabel("Message to the customer").fill(bn ? "আবার দেখা হবে।" : "We hope to see you another time.");
  await shot(owner, info, "admin-cancel");
  await button(owner, "Cancel the booking").click();
  await expect(pill(owner, "Cancelled")).toBeVisible();
  await page.goto(bookingUrl);
  await expect(page.getByText(t.booking.cancel.charge.replace("{amount}", "₹2,000"))).toBeVisible();
  await expect(button(page, t.booking.cancel.ask)).toHaveCount(0);
  await shot(page, info, "booking-cancelled");
});

test("settings for bookings", async ({ page }, info) => {
  test.skip(!info.project.name.startsWith("en-"), "the owner panel is in English");
  await ownAddress(page);
  await signInOwner(page);
  await page.goto("/admin/settings");
  await button(page, "Add a line").click();
  await button(page, "Save settings").click();
  await expect(page.getByLabel("Charge in %").first()).toHaveAttribute("aria-invalid", "true");
  await shot(page, info, "admin-settings-errors");
  await button(page, "Remove line 1").click();
  await expect(page.getByRole("heading", { name: "Closed days" })).toBeVisible();
  await shot(page, info, "admin-settings");
});
