import { Types } from "mongoose";
import type { ReactElement } from "react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/cron/daily/route";
import PrintQuotationPage from "@/app/print/quotation/[revisionId]/page";
import { addDays, toLocalDate } from "@/core/dates";
import { newRequestKey } from "@/core/money-form";
import { workKey } from "@/modules/assignments/constants";
import * as assignmentActions from "@/modules/assignments/actions";
import { VendorAssignment } from "@/modules/assignments/model";
import { getMyWork, getWorkFigures, listMyWork } from "@/modules/assignments/queries";
import { getTracker } from "@/modules/assignments/tracker-queries";
import { answerRequest, asVendor, decideQuote, reportProgress, submitQuote } from "@/modules/assignments/service";
import * as bookingActions from "@/modules/bookings/actions";
import { checkDate } from "@/modules/bookings/availability";
import { Booking, StatusHistory } from "@/modules/bookings/model";
import { getMyBooking, listChanges, listMyBookings } from "@/modules/bookings/queries";
import { ServicePricingRule } from "@/modules/catalog/model";
import { servicePriceInput } from "@/modules/catalog/schema";
import { saveServicePrice } from "@/modules/catalog/service";
import { recordEnquiryAction } from "@/modules/enquiries/actions";
import { EmailLog, Notification } from "@/modules/notifications/model";
import * as paymentActions from "@/modules/payments/actions";
import { Payment } from "@/modules/payments/model";
import * as quotationActions from "@/modules/quotations/actions";
import { getMyQuotation, getQuotation, getSentQuotation } from "@/modules/quotations/queries";
import { ShareLink } from "@/modules/shares/model";
import { createOwner } from "@/modules/users/service";
import { clearAccounts, headersFor, outbox, registerVendor } from "../setup/auth";
import {
  accept,
  ask,
  caseOf,
  clearBookings,
  newCustomer,
  newVendor,
  ownerCase,
  pay,
  payment,
  price,
  sendQuotation,
  type TestCustomer,
  type TestVendor,
  work,
} from "../setup/bookings";
import { forbiddenIn, forbiddenInText } from "../setup/forbidden";
import { rule, serviceId, servicePrice, setupCatalogue, type TestOwner } from "../setup/pricing";

/** SEC-01 to SEC-03, VEN-08, QT-04: who may do what with a booking, and what each of them receives. */
const state = vi.hoisted(() => ({ headers: new Headers(), cronSecret: null as string | null }));
vi.mock("@/lib/env", async (original) => {
  const real = await original<{ getEnv: () => object }>();
  return { ...real, getEnv: () => ({ ...real.getEnv(), cronSecret: state.cronSecret }) };
});
vi.mock("next/headers", () => ({
  headers: async () => state.headers,
  cookies: async () => ({ set: () => {}, toString: () => state.headers.get("cookie") ?? "" }),
}));
vi.mock("next/cache", () => ({ refresh: () => {} }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("the not-found page");
  },
}));
vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);

const OWNER = { name: "Owner", email: "owner@example.com", password: "owner password 1" };
/** Private amounts and words of this test. No price a customer sees contains these digits. */
const PLANTED = ["1234500", "12,345", "987700", "9,877", "OVERRIDE-NOTE", "COST-NOTE", "VENDOR-NOTE", "OWNER-NOTE"];
const id = new Types.ObjectId().toHexString();
const booking = { id, version: 0 };
const today = toLocalDate();

type Action = (...input: unknown[]) => Promise<{ ok: boolean; data?: unknown; error?: { code: string } } | undefined>;
// The other payment actions, and the check that none is forgotten, are in forbidden-finance.test.ts.
const { recordPaymentAction, voidPaymentAction } = paymentActions;
const actions = { ...bookingActions, ...quotationActions, recordPaymentAction, voidPaymentAction, ...assignmentActions } as unknown as Record<string, Action>;
/** Valid input for every action, so a refusal is about who asks and not about what was sent. */
const DRAFT = {
  packageId: "",
  guests: 80, cateringType: "", menu: [], components: [], services: [], zoneId: "", overrides: [], lines: [], discount: null,
  noAutomaticDiscount: false, costs: [], advance: { kind: "percent", bp: 3000 }, validDays: 7, termsEn: "", termsBn: "", message: "",
};
const QUOTE = { ...booking, rows: [{ label: "All", amountPaise: 100 }], notes: "", validUntil: "" };
const OWNER_INPUT: Record<string, unknown[]> = {
  openEnquiryAction: [id],
  saveCaseDetailsAction: [
    { ...booking, eventTypeId: id, eventDate: "", startTime: "", endTime: "", place: "X", guestCount: "80", zoneId: "", services: [{ categoryId: id, serviceId: "", fulfilment: "" }] },
  ],
  saveCaseNotesAction: [{ ...booking, notes: "x" }],
  declineChangeAction: [{ id, answer: "x" }],
  confirmWithoutAdvanceAction: [{ ...booking, reason: "x" }],
  moveStageAction: [{ ...booking, to: "COMPLETED" }],
  cancelBookingAction: [{ ...booking, charge: 0, reason: "x", note: "" }],
  declineCancellationAction: [{ ...booking, note: "x" }],
  correctStatusAction: [{ ...booking, to: "CONFIRMED", reason: "x" }],
  openDayAction: [id],
  blockDaysAction: [{ from: addDays(today, 9), to: "", reason: "" }],
  startDraftAction: [{ bookingId: id, changeRequestId: "" }],
  copyToBookingAction: [{ revisionId: id, bookingId: id }],
  previewDraftAction: [{ revisionId: id, input: DRAFT }],
  saveDraftAction: [{ revisionId: id, version: 0, input: DRAFT }],
  discardDraftAction: [id, 0],
  sendDraftAction: [{ revisionId: id, version: 0, expectedTotalPaise: 1 }],
  recordPaymentAction: [newRequestKey(), payment(id, "1")],
  voidPaymentAction: [{ id, reason: "x" }],
  requestQuotesAction: [{ bookingId: id, vendorIds: [id], serviceKeys: ["catering"], message: "" }],
  decideQuoteAction: [{ ...booking, decision: "approve", expectedPaise: 1 }],
  cancelAssignmentAction: [{ ...booking, reason: "x" }],
  sharePhoneAction: [{ ...booking, allow: true }],
  approveCompletionAction: [booking],
  writeDownQuoteAction: [QUOTE],
  reportDayAction: [{ bookingId: id, step: "vendor_arrived", note: "", photoAssetId: "" }],
  correctUpdateAction: [{ id, how: "undo", reason: "x" }],
};
const CUSTOMER_INPUT: Record<string, unknown[]> = {
  askForChangeAction: [{ bookingId: id, kind: "other", guests: "", note: "x" }],
  askToCancelAction: [{ bookingId: id, reason: "x" }],
  answerQuotationAction: [{ revisionId: id, action: "accept" }],
};
const VENDOR_INPUT: Record<string, unknown[]> = {
  answerRequestAction: [{ ...booking, accept: true }],
  submitQuoteAction: [QUOTE],
  moveWorkAction: [{ ...booking, to: "preparing" }],
  reportProgressAction: [{ id, step: "progress_note", note: "x", photoAssetId: "" }],
};
/** What the owner writes down for someone else: a request, a customer's answer and a vendor's. */
const WRITE_DOWN: [Action, unknown][] = [
  [recordEnquiryAction as Action, {}],
  [quotationActions.writeDownAnswerAction as Action, { revisionId: id, action: "accept" }],
  [assignmentActions.writeDownAnswerAction as Action, { ...booking, accept: true }],
];
/** For the owner and the customer; and one that answers nothing to anybody. */
const OTHERS = ["shareQuotationAction", "quotationViewedAction", "writeDownAnswerAction"];

let owner: TestOwner;
let mandap: string;
let me: TestCustomer;

beforeAll(async () => {
  owner = await setupCatalogue();
  mandap = await serviceId("mandap");
});
beforeEach(async () => {
  await clearAccounts();
  await clearBookings();
  await ShareLink.collection.deleteMany({});
  owner = { ...owner, userId: await createOwner(owner, OWNER) };
  await ServicePricingRule.collection.deleteMany({});
  await saveServicePrice(owner, servicePriceInput.parse(servicePrice(mandap, { rule: rule({ type: "FIXED", price: "20000" }), vendorRate: "12345" })));
  me = await newCustomer(owner);
  state.headers = new Headers();
});

const as = async (email: string, password?: string) => {
  state.headers = await headersFor(email, password);
};

describe("actions", () => {
  it("are all covered here", () => {
    const covered = [...Object.keys(OWNER_INPUT), ...Object.keys(CUSTOMER_INPUT), ...Object.keys(VENDOR_INPUT), ...OTHERS];
    expect(Object.keys(actions).sort()).toEqual(covered.sort());
  });

  it.each(["a visitor", "a customer", "a waiting vendor", "an approved vendor", "the owner"])("%s gets only what is theirs", async (who) => {
    let code = "NOT_FOUND"; // a signed-in person is not told that an action exists
    if (who === "a visitor") code = "UNAUTHENTICATED";
    else if (who === "a customer") await as(me.email);
    else if (who === "the owner") await as(OWNER.email, OWNER.password);
    else await as(who === "an approved vendor" ? (await newVendor(owner, ["catering"])).email : (await registerVendor(owner)).email);
    const refused = {
      ...(who === "the owner" ? {} : OWNER_INPUT),
      ...(who === "a customer" ? {} : CUSTOMER_INPUT),
      ...(who === "an approved vendor" ? {} : VENDOR_INPUT),
    };
    for (const [name, input] of Object.entries(refused)) {
      expect(await actions[name]!(...input), name).toMatchObject({ ok: false, error: { code } });
    }
    if (who !== "the owner") {
      for (const [action, input] of WRITE_DOWN) expect(await action(input)).toMatchObject({ ok: false, error: { code } });
    }
    if (who !== "the owner" && who !== "a customer") {
      expect(await actions.shareQuotationAction!({ revisionId: id, days: 7 })).toMatchObject({ ok: false, error: { code } });
    }
    expect(await actions.quotationViewedAction!(id)).toBeUndefined();
    expect(await Booking.countDocuments()).toBe(0);
  });

  it("the owner's own actions work with this input once the record exists", async () => {
    await as(OWNER.email, OWNER.password);
    for (const [name, input] of Object.entries(OWNER_INPUT)) {
      if (name === "blockDaysAction") continue;
      expect(await actions[name]!(...input), `${name}: the input is valid, only the record is missing`).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    }
  });
});

/** One booking with private figures everywhere they can be, from the enquiry to the running event. */
async function planted(): Promise<{ id: string; quotation: string; vendor: TestVendor; job: string }> {
  const bookingId = await ownerCase(owner, me);
  const need = workKey((await caseOf(bookingId)).services[0]!.key);
  const vendor = await newVendor(owner, [need]);
  const other = await newVendor(owner, [need], "RIVAL-VENDOR");
  await ask(owner, bookingId, [vendor, other], [need]);
  for (const [who, rupees] of [[vendor, 9_877], [other, 9_001]] as const) {
    await answerRequest(asVendor(who), { ...(await work(who)), accept: true });
    await submitQuote(asVendor(who), { ...(await work(who)), ...price(rupees), notes: "VENDOR-NOTE" });
  }
  const line = "owner:gate";
  const quotation = await sendQuotation(owner, bookingId, mandap, {
    lines: [{ id: "gate", nameEn: "Gate", nameBn: "", amountPaise: 3_000_00, note: "COST-NOTE" }],
    overrides: [{ lineId: line, amountPaise: 2_500_00, note: "OVERRIDE-NOTE" }],
    costs: [{ lineId: line, paise: 9_877_00 }],
  });
  await Booking.updateOne({ _id: bookingId }, { $set: { ownerNotes: "OWNER-NOTE" } });
  await decideQuote(owner, { ...(await work(vendor)), decision: "approve", expectedPaise: 9_877_00 });
  await accept(me, quotation);
  await pay(owner, bookingId, "8000");
  const job = await work(vendor);
  await VendorAssignment.collection.updateOne({ _id: new Types.ObjectId(job.id) }, { $set: { status: "in_progress" } });
  await reportProgress(vendor, { id: job.id, step: "decoration_completed", note: "VENDOR-NOTE", photoAssetId: "" });
  return { id: bookingId, quotation, vendor, job: job.id };
}

describe("what each person receives", () => {
  it("the customer: no cost, note, vendor or margin, on any screen, in any message", async () => {
    const { id: bookingId, quotation } = await planted();
    const sent = await Promise.all([
      listMyBookings(me),
      getMyBooking(me, bookingId),
      listChanges(me, bookingId),
      getMyQuotation(me, bookingId),
      getSentQuotation(me, new Types.ObjectId(quotation)),
      checkDate(me, addDays(today, 60)),
      getTracker(me, bookingId),
    ]);
    expect(sent[1]).toMatchObject({ receivedPaise: 8_000_00, progress: [{ step: "decoration_completed" }] });
    expect(sent[3]?.quotation.document.totals.totalPaise).toBe(23_000_00);
    expect(forbiddenIn(sent, { planted: [...PLANTED, "RIVAL-VENDOR", "Test Flowers"] })).toEqual([]);
    const messages = [
      ...(await Notification.find({ recipientUserId: me.userId }).lean()).map((n) => n.params),
      ...(await EmailLog.find({ to: me.email, params: { $ne: null } }).lean()).map((m) => m.params),
      ...outbox.filter((m) => m.to === me.email).map((m) => [m.subject, m.text]),
    ];
    expect(messages.length).toBeGreaterThan(6);
    expect(forbiddenIn(messages, { planted: [...PLANTED, "RIVAL-VENDOR"] })).toEqual([]);
    const ownerSees = await getQuotation(owner, quotation);
    expect(forbiddenIn(ownerSees, { planted: ["OVERRIDE-NOTE", "987700"] }), "the check works").not.toEqual([]);
  });

  it("the vendor: no selling price, no other vendor, and of the customer the first name", async () => {
    const { vendor, job } = await planted();
    const sent = await Promise.all([listMyWork(vendor), getMyWork(vendor, job), getWorkFigures(vendor)]);
    expect(sent[1]).toMatchObject({ customer: "Test", customerPhone: null, agreedCostPaise: 9_877_00 });
    // Their own agreed cost is theirs to see.
    const theirs = ["2000000", "2300000", "20,000", "23,000", "800000", "RIVAL-VENDOR", "OWNER-NOTE", "OVERRIDE-NOTE", "COST-NOTE", "Test Customer", me.email, "9830012345"];
    expect(forbiddenIn(sent, { planted: theirs, allow: ["agreedCostPaise"] })).toEqual([]);
    const messages = [
      ...(await Notification.find({ recipientUserId: vendor.userId }).lean()).map((n) => n.params),
      ...outbox.filter((m) => m.to === vendor.email).map((m) => [m.subject, m.text]),
    ];
    expect(messages.length).toBeGreaterThan(3);
    expect(forbiddenIn(messages, { planted: theirs })).toEqual([]);
  });
});

describe("the print page and private links", () => {
  const prints = (revisionId: string, query: object = {}) =>
    (PrintQuotationPage({ params: Promise.resolve({ revisionId }), searchParams: Promise.resolve(query) } as never) as Promise<ReactElement>).then(
      () => true,
      (error: Error) => {
        expect(error.message).toBe("the not-found page");
        return false;
      },
    );
  const share = async (revisionId: string) => {
    const result = await actions.shareQuotationAction!({ revisionId, days: 7 });
    return result?.ok ? new URL((result.data as { url: string }).url).pathname.split("/").at(-1)! : null;
  };

  it("open for the customer, the owner and the holder of the link, and for nobody else", async () => {
    const { quotation, vendor } = await planted();
    const stranger = await newCustomer(owner);
    expect(await prints(quotation), "a visitor").toBe(false);
    await as(vendor.email);
    expect(await prints(quotation), "the vendor of the event").toBe(false);
    await as(stranger.email);
    expect(await prints(quotation), "another customer").toBe(false);
    expect(await share(quotation), "another customer cannot make a link").toBeNull();
    expect(await actions.answerQuotationAction!({ revisionId: quotation, action: "accept" })).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    await as(OWNER.email, OWNER.password);
    expect(await prints(quotation), "the owner").toBe(true);
    await as(me.email);
    expect(await prints(quotation), "the customer").toBe(true);

    const token = (await share(quotation))!;
    state.headers = new Headers();
    expect(await prints(quotation, { t: token }), "the link").toBe(true);
    expect(await prints(id, { t: token }), "the link for another quotation").toBe(false);
    expect(await prints(quotation, { t: "A".repeat(43) }), "a guessed link").toBe(false);
    await ShareLink.updateOne({}, { $set: { revokedAt: new Date() } });
    expect(await prints(quotation, { t: token }), "a stopped link").toBe(false);
  });

  it("a draft is not there for anyone, and cannot be shared", async () => {
    const bookingId = await ownerCase(owner, me);
    await as(OWNER.email, OWNER.password);
    const draft = (await actions.startDraftAction!({ bookingId, changeRequestId: "" }))!.data as string;
    expect(await prints(draft)).toBe(false);
    expect(await share(draft)).toBeNull();
    await as(me.email);
    expect(await prints(draft)).toBe(false);
    expect(await getMyQuotation(me, bookingId)).toBeNull();
  });
});

describe("the daily job", () => {
  const call = (run: typeof GET, authorization?: string) =>
    run(new Request("http://x/api/cron/daily", { headers: authorization ? { authorization } : {} }));

  it("runs only with its secret, by GET and by POST", async () => {
    const secret = "s".repeat(40);
    expect((await call(POST, "Bearer ")).status, "no secret is set up").toBe(401);
    state.cronSecret = secret;
    for (const wrong of [undefined, "", "Bearer", `Bearer ${"x".repeat(40)}`, secret, `Basic ${secret}`]) {
      expect((await call(POST, wrong)).status, String(wrong)).toBe(401);
    }
    for (const run of [GET, POST]) {
      const response = await call(run, `Bearer ${secret}`);
      expect(response.status).toBe(200);
      const text = await response.text();
      expect(JSON.parse(text)).toMatchObject({ expired: 0, failed: [] });
      expect(forbiddenInText(text)).toEqual([]);
    }
    state.cronSecret = null;
    expect(await StatusHistory.countDocuments()).toBe(0);
    expect(await Payment.countDocuments()).toBe(0);
  });
});
