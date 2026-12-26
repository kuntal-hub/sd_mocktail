import { Types } from "mongoose";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, toLocalDate } from "@/core/dates";
import { type Period, periodQuery, type ProfitView } from "@/core/finance";
import { formatINR, fromRupees as rs } from "@/core/money";
import { newRequestKey } from "@/core/money-form";
import type { ServiceKey } from "@/core/service-types";
import { workKey } from "@/modules/assignments/constants";
import { VendorAssignment } from "@/modules/assignments/model";
import { answerRequest, asVendor, decideQuote, submitQuote } from "@/modules/assignments/service";
import { buildCsv } from "@/modules/backup/csv";
import { runDailyJob } from "@/modules/bookings/daily";
import { getCaseMoney } from "@/modules/bookings/money";
import { advanceStage, cancelCase, completeCase } from "@/modules/bookings/stages";
import { ServicePricingRule } from "@/modules/catalog/model";
import { servicePriceInput } from "@/modules/catalog/schema";
import { saveServicePrice } from "@/modules/catalog/service";
import { Commission } from "@/modules/commissions/model";
import { commissionForm } from "@/modules/commissions/schema";
import { addCommission, markCommissionPaid, voidCommission } from "@/modules/commissions/service";
import { Customer } from "@/modules/customers/model";
import { expenseForm } from "@/modules/expenses/schema";
import { addExpense } from "@/modules/expenses/service";
import { Notification } from "@/modules/notifications/model";
import { customersStillPay, openCustomerAccounts } from "@/modules/payments/due";
import { Payment } from "@/modules/payments/model";
import { getMyMoney, getReceipt, listBookingPayments } from "@/modules/payments/queries";
import { paidForm, refundForm } from "@/modules/payments/schema";
import { paymentReminderText } from "@/modules/payments/reminder";
import { recordRefund, rejectPayment, submitPayment, verifyPayment, voidPayment } from "@/modules/payments/service";
import { Referral } from "@/modules/referrals/model";
import { countRewardsToDecide, getMyReferrals, getReferralRules, getReferralSettings, listReferrals } from "@/modules/referrals/queries";
import { approveReward, rejectReward, saveReferralSettings } from "@/modules/referrals/rewards";
import { referralSettings } from "@/modules/referrals/schema";
import { enterCode, giveCode } from "@/modules/referrals/service";
import type { Report, ReportKey } from "@/modules/reports/kinds";
import { netProfitFor } from "@/modules/reports/queries";
import { buildReport, cashFlowFor, centralFigures, monthlyFigures } from "@/modules/reports/reports";
import { createOwner } from "@/modules/users/service";
import { VendorPayment } from "@/modules/vendorPayments/model";
import { getMyMoney as getVendorMoney, listBookingVendorAccounts, openVendorAccounts, vendorsStillGet } from "@/modules/vendorPayments/queries";
import { vendorPaymentForm } from "@/modules/vendorPayments/schema";
import { recordVendorPayment, settleVendor, voidVendorPayment } from "@/modules/vendorPayments/service";
import { clearAccounts } from "../setup/auth";
import { accept, ask, caseOf, clearBookings, EVENT_DAY, newCustomer, newVendor, ownerCase, pay, price, sendQuotation, type TestCustomer, type TestVendor, work, workRow } from "../setup/bookings";
import { rule, serviceId, servicePrice, setupCatalogue, type TestOwner } from "../setup/pricing";

vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);

const today = toLocalDate();
const ALL = { from: null, to: null };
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
  owner = { ...owner, userId: await createOwner(owner, { name: "Owner", email: "owner@example.com", password: "owner password 1" }) };
  await ServicePricingRule.collection.deleteMany({});
  await saveServicePrice(owner, servicePriceInput.parse(servicePrice(mandap, { rule: rule({ type: "FIXED", price: "200000" }), vendorRate: "120000" })));
  me = await newCustomer(owner);
});

const at = async (id: string) => ({ id, version: (await caseOf(id)).version });
const figures = async (id: string) => (await getCaseMoney(owner, id))!;
const told = async (who: { userId: Types.ObjectId }) => (await Notification.find({ recipientUserId: who.userId }).sort({ createdAt: 1, _id: 1 }).lean()).map((n) => n.type);

/** The booking of §16.2: 2,00,000 less 10,000, advance 50,000. */
async function agreed(): Promise<string> {
  const booking = await ownerCase(owner, me);
  const revision = await sendQuotation(owner, booking, mandap, {
    discount: { kind: "fixed", valueBp: null, valuePaise: rs(10_000), nameEn: "Festival", nameBn: "" },
    advance: { kind: "fixed", paise: rs(50_000) },
  });
  await accept(me, revision);
  return booking;
}
async function withVendor(booking: string, rupees = 120_000): Promise<TestVendor> {
  const need: ServiceKey = workKey((await caseOf(booking)).services[0]!.key);
  const vendor = await newVendor(owner, [need], "Asha Flowers");
  await ask(owner, booking, [vendor], [need]);
  await answerRequest(asVendor(vendor), { ...(await work(vendor)), accept: true });
  await submitQuote(asVendor(vendor), { ...(await work(vendor)), ...price(rupees) });
  await decideQuote(owner, { ...(await work(vendor)), decision: "approve", expectedPaise: rs(rupees) });
  return vendor;
}
const payVendor = async (vendor: TestVendor, rupees: number, over: object = {}, key: string = newRequestKey()) =>
  recordVendorPayment(
    owner,
    key,
    vendorPaymentForm.parse({
      assignmentId: (await workRow(vendor))._id.toHexString(), type: "payment", kind: "partial", amount: rs(rupees), paidOn: today, method: "upi",
      reference: "", notes: "for the owner only", overAgreedOk: false, ...over,
    }),
  );
const refund = (bookingId: string, rupees: number, kind: string, over: object = {}, key: string = newRequestKey()) =>
  recordRefund(owner, key, refundForm.parse({ bookingId, kind, paid: true, amount: rs(rupees), paidOn: today, method: "upi", reference: "R-100200", reason: "As agreed", ...over }));
const commission = (bookingId: string, over: object = {}, key: string = newRequestKey()) =>
  addCommission(owner, key, commissionForm.parse({ basis: "fixed", bookingId, direction: "payable", vendorId: "", partyName: "Hall manager", dueDate: "", notes: "", amount: rs(5_000), rate: "", base: "", ...over }));
const expense = (bookingId: string, rupees: number, over: object = {}) =>
  addExpense(
    owner,
    newRequestKey(),
    expenseForm.parse({
      category: "operational", description: "Permission", amount: rs(rupees), date: today, paid: "paid", paidAmount: null, paidOn: today, method: "cash", partnerId: "",
      notes: "", billAssetId: "", bookingId, doubleCountOk: false, ...over,
    }),
  );
const sent = (bookingId: string, rupees: number, reference: string, over: object = {}) =>
  paidForm.parse({ bookingId, amount: rs(rupees), paidOn: today, reference, proofAssetId: "", ...over });
const lastPayment = async () => {
  const row = (await Payment.findOne().sort({ _id: -1 }).lean())!;
  return { id: row._id.toHexString(), version: row.version };
};
const verify = async (over: object = {}) => verifyPayment(owner, { ...(await lastPayment()), sameReferenceOk: false, overpaymentOk: false, ...over });

/** The event is over; the vendors have done their work. */
async function complete(booking: string): Promise<void> {
  await VendorAssignment.collection.updateMany({}, { $set: { status: "completed" } });
  await advanceStage(owner, { ...(await at(booking)), to: "PREPARATION" });
  await advanceStage(owner, { ...(await at(booking)), to: "IN_PROGRESS" });
  await completeCase(owner, await at(booking));
}

describe("the example of §16.2", () => {
  it("comes out exactly, step by step", async () => {
    const booking = await agreed();
    expect(await figures(booking)).toMatchObject({ agreedPaise: rs(190_000), outstandingPaise: rs(190_000) });
    const vendor = await withVendor(booking);
    await pay(owner, booking, "50000");
    await pay(owner, booking, "60000", { kind: "partial" });
    expect(await figures(booking)).toMatchObject({ receivedPaise: rs(110_000), outstandingPaise: rs(80_000) });
    await pay(owner, booking, "80000", { kind: "final" });
    expect(await figures(booking)).toMatchObject({ outstandingPaise: 0 });

    await payVendor(vendor, 70_000);
    const [account] = await listBookingVendorAccounts(owner, { id: booking, status: (await caseOf(booking)).status });
    expect(account).toMatchObject({ costPaise: rs(120_000), paidPaise: rs(70_000), duePaise: rs(50_000) });
    expect(await figures(booking)).toMatchObject({ vendorCostPaise: rs(120_000), vendorPaidPaise: rs(70_000), grossMarginPaise: rs(70_000) });

    await expense(booking, 8_000);
    await commission(booking);
    await refund(booking, 3_000, "price_reduction");
    expect(await figures(booking)).toMatchObject({ grossMarginPaise: rs(67_000), leftPaise: rs(54_000), outstandingPaise: 0, refundedPaise: rs(3_000) });

    // Nothing counts in the accounts before the event is completed; until then it is a projection.
    expect(await netProfitFor(owner, ALL)).toMatchObject({ bookings: 0, revenuePaise: 0 });
    expect(await netProfitFor(owner, ALL, "projection")).toMatchObject({ bookings: 1, netProfitPaise: rs(54_000) });
    await complete(booking);
    expect(await netProfitFor(owner, ALL)).toMatchObject({ bookings: 1, grossMarginPaise: rs(67_000), netProfitPaise: rs(54_000), vendorDuePaise: rs(50_000) });
    expect(await netProfitFor(owner, { from: EVENT_DAY, to: EVENT_DAY })).toMatchObject({ bookings: 1 });
  });
});

describe("a payment sent in by the customer (PAY-03, PAY-04)", () => {
  it("changes nothing until the owner has verified it, and then confirms the booking", async () => {
    const booking = await agreed();
    const key = newRequestKey();
    await submitPayment(me, key, sent(booking, 50_000, "4123 5678 9012"));
    await submitPayment(me, key, sent(booking, 50_000, "4123 5678 9012"));
    expect(await Payment.countDocuments()).toBe(1);
    expect(await caseOf(booking)).toMatchObject({ status: "AWAITING_ADVANCE" });
    expect(await figures(booking)).toMatchObject({ receivedPaise: 0, outstandingPaise: rs(190_000) });
    expect(await getMyMoney(me, booking)).toMatchObject({ receivedPaise: 0, waitingPaise: rs(50_000), payments: [{ status: "awaiting_verification", kind: "advance", receiptNumber: null }] });
    expect(await told(owner)).toContain("paymentSubmitted");
    const { id } = await lastPayment();
    expect(await getReceipt(owner, new Types.ObjectId(id)), "no receipt for unchecked money").toBeNull();

    expect(await verify()).toEqual({ confirmed: true });
    expect(await caseOf(booking)).toMatchObject({ status: "CONFIRMED", bookingNumber: expect.stringMatching(/^SD-BK-/) });
    expect(await figures(booking)).toMatchObject({ receivedPaise: rs(50_000) });
    const receipt = await getReceipt({ ...owner, customerId: me.customerId }, new Types.ObjectId(id));
    expect(receipt).toMatchObject({ amountPaise: rs(50_000), number: expect.stringMatching(/^SD-RC-/), customer: "Test Customer", taxOn: false });
    const other = await newCustomer(owner);
    expect(await getReceipt({ ...owner, customerId: other.customerId }, new Types.ObjectId(id))).toBeNull();
    await expect(verify(), "only once").rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
  });

  it("is refused with a reason that the customer can read", async () => {
    const booking = await agreed();
    await submitPayment(me, newRequestKey(), sent(booking, 50_000, "412356789012"));
    await rejectPayment(owner, { ...(await lastPayment()), reason: "It has not arrived" });
    expect(await getMyMoney(me, booking)).toMatchObject({ receivedPaise: 0, waitingPaise: 0, payments: [{ status: "rejected", reason: "It has not arrived" }] });
    expect(await told(me)).toContain("paymentRejected");
    await submitPayment(me, newRequestKey(), sent(booking, 50_000, "412356789012"));
    expect(await Payment.countDocuments({ status: "awaiting_verification" }), "they may try the same reference again").toBe(1);
  });

  it("warns about a used reference and about too much money, and lets the owner decide", async () => {
    const booking = await agreed();
    await pay(owner, booking, "50000", { method: "upi", reference: "UTR-777888999" });
    await expect(submitPayment(me, newRequestKey(), sent(booking, 1_000, "utr 777888999"))).rejects.toMatchObject({ fieldErrors: { reference: "payment.errors.sameReference" } });

    const second = await newCustomer(owner);
    const theirs = await ownerCase(owner, second);
    await accept(second, await sendQuotation(owner, theirs, mandap));
    await submitPayment(second, newRequestKey(), sent(theirs, 250_000, "UTR777888999"));
    await expect(verify()).rejects.toMatchObject({ fieldErrors: { overpaymentOk: "money.errors.overpayment" } });
    await expect(verify({ overpaymentOk: true })).rejects.toMatchObject({ fieldErrors: { sameReferenceOk: "money.errors.sameReference" } });
    await verify({ overpaymentOk: true, sameReferenceOk: true });
    expect(await figures(theirs)).toMatchObject({ receivedPaise: rs(250_000), outstandingPaise: -rs(50_000) });
  });

  it("can be sent only for their own booking with a price, five at a time", async () => {
    const booking = await agreed();
    const stranger = await newCustomer(owner);
    await expect(submitPayment(stranger, newRequestKey(), sent(booking, 1_000, "ABC123456"))).rejects.toMatchObject({ code: "NOT_FOUND" });
    const noPrice = await ownerCase(owner, me);
    await expect(submitPayment(me, newRequestKey(), sent(noPrice, 1_000, "ABC123456"))).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
    for (let i = 0; i < 5; i++) await submitPayment(me, newRequestKey(), sent(booking, 1_000, `ABC12345${i}`));
    await expect(submitPayment(me, newRequestKey(), sent(booking, 1_000, "ABC123459"))).rejects.toMatchObject({ messageKey: "payment.errors.tooMany" });
  });

  it("is counted once when the owner verifies it twice at the same moment", async () => {
    const booking = await agreed();
    await submitPayment(me, newRequestKey(), sent(booking, 50_000, "412356789012"));
    const row = { ...(await lastPayment()), sameReferenceOk: false, overpaymentOk: false };
    const results = await Promise.allSettled([verifyPayment(owner, row), verifyPayment(owner, row)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await figures(booking)).toMatchObject({ receivedPaise: rs(50_000) });
  });
});

describe("refunds (PAY-06)", () => {
  it("after cancelling: 30,000 received, 10,000 kept, 20,000 back, and then it is Refunded", async () => {
    const booking = await agreed();
    await pay(owner, booking, "30000");
    await cancelCase(owner, { ...(await at(booking)), chargePaise: rs(10_000), reason: "They asked", note: "" });
    expect(await caseOf(booking)).toMatchObject({ status: "REFUND_PENDING" });
    expect(await getMyMoney(me, booking)).toMatchObject({ toPayPaise: rs(10_000), duePaise: -rs(20_000) });
    await expect(refund(booking, 20_001, "cancellation")).rejects.toMatchObject({ fieldErrors: { amount: "money.errors.moreThanOwed" } });
    await refund(booking, 5_000, "cancellation");
    expect(await caseOf(booking)).toMatchObject({ status: "REFUND_PENDING" });
    const key = newRequestKey();
    await refund(booking, 15_000, "cancellation", {}, key);
    await refund(booking, 15_000, "cancellation", {}, key);
    expect(await caseOf(booking)).toMatchObject({ status: "REFUNDED" });
    expect(await figures(booking)).toMatchObject({ refundedPaise: rs(20_000), outstandingPaise: 0 });
    expect(await netProfitFor(owner, ALL)).toMatchObject({ revenuePaise: rs(10_000), netProfitPaise: rs(10_000), owedToCustomersPaise: 0 });
    expect((await told(me)).filter((t) => t === "refundSent")).toHaveLength(2);
  });

  it("a price reduction without money going back lowers what is still to pay", async () => {
    const booking = await agreed();
    await pay(owner, booking, "50000");
    await refund(booking, 3_000, "price_reduction", { paid: false });
    expect(await figures(booking)).toMatchObject({ outstandingPaise: rs(137_000), refundedPaise: 0, priceReductionPaise: rs(3_000) });
    expect(await getMyMoney(me, booking)).toMatchObject({ toPayPaise: rs(187_000), duePaise: rs(137_000) });
    const [, reduction] = await listBookingPayments(owner, booking);
    await voidPayment(owner, { id: reduction!.id, reason: "Agreed otherwise" });
    expect(await figures(booking)).toMatchObject({ outstandingPaise: rs(140_000) });
    await expect(refund(booking, 60_000, "price_reduction"), "never more than came in").rejects.toMatchObject({ fieldErrors: { amount: "money.errors.moreThanReceived" } });
  });

  it("an overpayment goes back, and nothing else under that name", async () => {
    const booking = await agreed();
    await expect(refund(booking, 1, "overpayment")).rejects.toMatchObject({ code: "VALIDATION" });
    await pay(owner, booking, "200000", { overpaymentOk: true });
    await refund(booking, 10_000, "overpayment");
    expect(await figures(booking)).toMatchObject({ outstandingPaise: 0, priceReductionPaise: 0 });
    await expect(refund(booking, 1, "cancellation")).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
  });
});

describe("vendors (PAY-07, PAY-09)", () => {
  it("asks before paying more than agreed, counts one sending once, and takes back what was returned", async () => {
    const booking = await agreed();
    const vendor = await withVendor(booking);
    const key = newRequestKey();
    await payVendor(vendor, 70_000, {}, key);
    await payVendor(vendor, 70_000, {}, key);
    await expect(payVendor(vendor, 60_000)).rejects.toMatchObject({ fieldErrors: { overAgreedOk: "money.errors.overAgreed" } });
    await payVendor(vendor, 60_000, { overAgreedOk: true });
    await expect(payVendor(vendor, 130_001, { type: "return" })).rejects.toMatchObject({ fieldErrors: { amount: "money.errors.moreThanPaid" } });
    await payVendor(vendor, 10_000, { type: "return" });
    expect(await figures(booking)).toMatchObject({ vendorCostPaise: rs(120_000), vendorPaidPaise: rs(120_000) });

    const mine = await getVendorMoney(vendor);
    expect(mine).toMatchObject({ agreedPaise: rs(120_000), paidPaise: rs(120_000), duePaise: 0 });
    expect(JSON.stringify(mine)).not.toContain("for the owner only");
    expect(await told(vendor)).toContain("vendorPaid");

    const row = (await VendorPayment.findOne({ amountPaise: rs(70_000) }).lean())!;
    await voidVendorPayment(owner, { id: row._id.toHexString(), reason: "Wrong vendor" });
    expect(await figures(booking)).toMatchObject({ vendorPaidPaise: rs(50_000) });
    await expect(voidVendorPayment(owner, { id: row._id.toHexString(), reason: "Again" })).rejects.toMatchObject({ messageKey: "money.errors.alreadyVoid" });
  });

  it("after a cancellation costs what they were paid, until the owner settles it", async () => {
    const booking = await agreed();
    const vendor = await withVendor(booking);
    await pay(owner, booking, "50000");
    await payVendor(vendor, 20_000);
    await cancelCase(owner, { ...(await at(booking)), chargePaise: rs(50_000), reason: "They asked", note: "" });
    expect(await figures(booking)).toMatchObject({ vendorCostPaise: rs(20_000), leftPaise: rs(30_000) });
    const { _id, version } = await workRow(vendor);
    await settleVendor(owner, { assignmentId: _id.toHexString(), version, amount: rs(15_000) });
    expect(await figures(booking)).toMatchObject({ vendorCostPaise: rs(15_000), leftPaise: rs(35_000) });
    const [account] = await listBookingVendorAccounts(owner, { id: booking, status: (await caseOf(booking)).status });
    expect(account).toMatchObject({ duePaise: -rs(5_000) });
  });

  it("warns when an expense may be the vendor's work a second time (EXP-04)", async () => {
    const booking = await agreed();
    await withVendor(booking);
    const doubt = { fieldErrors: { doubleCountOk: "money.errors.doubleCount" } };
    await expect(expense(booking, 500, { category: "decoration" }), "the same kind of work").rejects.toMatchObject(doubt);
    await expect(expense(booking, 120_000), "the same amount").rejects.toMatchObject(doubt);
    await expense(booking, 500, { category: "decoration", doubleCountOk: true });
    await expense(booking, 500);
    expect(await figures(booking)).toMatchObject({ expensesPaise: rs(1_000) });
  });
});

describe("commissions (FIN-03)", () => {
  it("works out a percentage from the stated base and keeps the amount", async () => {
    const booking = await agreed();
    await expect(commission(booking, { basis: "percent", amount: null, rate: "10", base: "vendor_cost" }), "no vendor yet").rejects.toMatchObject({ fieldErrors: { base: "money.errors.baseUnknown" } });
    await withVendor(booking);
    await commission(booking, { basis: "percent", amount: null, rate: "10", base: "vendor_cost", direction: "receivable" });
    const id = await commission(booking, { basis: "percent", amount: null, rate: "2.5", base: "agreed_price_ex_tax" });
    expect((await Commission.findById(id).lean())!).toMatchObject({ amountPaise: rs(4_750), basePaise: rs(190_000), rateBp: 250 });
    expect(await figures(booking)).toMatchObject({ commissionsReceivablePaise: rs(12_000), commissionsPayablePaise: rs(4_750), leftPaise: rs(77_250) });

    const version = (await Commission.findById(id).lean())!.version;
    const paid = { id, version, paidOn: today, method: "cash" as const, reference: "" };
    await markCommissionPaid(owner, paid);
    await expect(markCommissionPaid(owner, paid)).rejects.toMatchObject({ code: "CONFLICT" });
    await voidCommission(owner, { id, reason: "Not agreed" });
    expect(await figures(booking)).toMatchObject({ commissionsPayablePaise: 0, leftPaise: rs(82_000) });
  });
});

describe("the reports (FIN-01, FIN-02)", () => {
  const PROFIT = ["Revenue", "Vendor cost", "Commissions", "Expenses", "Net profit"];
  /** The columns that hold money, added up from the rows and as the report's own total. */
  function columnsOf(report: Report): Record<string, { added: number; total: number }> {
    return Object.fromEntries(
      report.columns.flatMap((c, i) =>
        c.kind === "money" ? [[c.label, { added: report.rows.reduce((n, r) => n + Number(r.cells[i]), 0), total: Number(report.total![i]) }]] : [],
      ),
    );
  }

  /** One finished event, one cancelled, one still to come, and an expense of no booking. */
  async function threeBookings(): Promise<string> {
    const done = await agreed();
    const vendor = await withVendor(done);
    await pay(owner, done, "190000");
    await payVendor(vendor, 70_000);
    await expense(done, 8_000);
    await commission(done);
    await refund(done, 3_000, "price_reduction");
    await complete(done);

    const off = await agreed();
    await pay(owner, off, "30000", { kind: "partial" });
    await cancelCase(owner, { ...(await at(off)), reason: "They asked", note: "", chargePaise: rs(10_000) });

    const coming = await agreed();
    await withVendor(coming, 100_000);
    await pay(owner, coming, "50000");
    await expense("", 2_000);
    return coming;
  }

  it("agree with each other for the same days, on the screen and in the CSV file", async () => {
    await threeBookings();
    const periods: Period[] = [ALL, { from: EVENT_DAY, to: EVENT_DAY }, { from: today, to: today }];
    const views: ProfitView[] = ["actual", "projection"];
    for (const period of periods) {
      for (const view of views) {
        const f = await netProfitFor(owner, period, view);
        const main = [f.revenuePaise, f.vendorCostPaise, f.commissionsPayablePaise - f.commissionsReceivablePaise, f.expensesPaise, f.netProfitPaise];
        for (const key of ["monthly", "daily", "bookings"] as ReportKey[]) {
          const columns = columnsOf(await buildReport(owner, key, period, view));
          PROFIT.forEach((label, i) => expect(columns[label], `${key} ${label} ${view}`).toEqual({ added: main[i], total: main[i] }));
        }
        expect(columnsOf(await buildReport(owner, "services", period, view)).Revenue).toEqual({ added: f.revenuePaise, total: f.revenuePaise });
        const statement = await buildReport(owner, "profit-loss", period, view);
        const line = (id: string) => statement.rows.find((r) => r.id === id)!.cells[1];
        expect([line("revenue"), line("margin"), statement.total![1]]).toEqual([f.revenuePaise, f.grossMarginPaise, f.netProfitPaise]);
        const items = statement.rows.filter((r) => !r.strong).reduce((n, r) => n + Number(r.cells[1]), 0);
        expect(items, "the lines of the statement lead to its result").toBe(f.netProfitPaise);
        expect(await centralFigures(owner, period, view)).toMatchObject(f);
      }
    }
    // 1,87,000 of the finished event and 10,000 kept from the cancelled one, less costs.
    expect(await netProfitFor(owner, ALL)).toMatchObject({ bookings: 2, revenuePaise: rs(197_000), netProfitPaise: rs(62_000) });
    const csv = (await buildCsv(owner, "report-monthly", new URLSearchParams(periodQuery({ preset: "all", period: ALL }))))!;
    expect(csv.trimEnd().split("\r\n").at(-1)).toBe("Total,2,197000.00,120000.00,5000.00,10000.00,62000.00");
    expect(await buildCsv(owner, "report-everything", new URLSearchParams())).toBeNull();
  });

  it("names the services of a booking, and keeps a cancellation charge apart", async () => {
    await threeBookings();
    const { rows } = await buildReport(owner, "services", ALL, "actual");
    expect(rows).toHaveLength(2);
    expect(rows[1]!.cells).toEqual(["Cancellation charges", 1, rs(10_000)]);
  });

  it("cash flow counts money on the day it moved, whatever the event", async () => {
    await threeBookings();
    expect(await cashFlowFor(owner, { from: today, to: today })).toMatchObject({
      customersInPaise: rs(270_000),
      refundsOutPaise: rs(3_000),
      vendorsOutPaise: rs(70_000),
      expensesOutPaise: rs(10_000),
      commissionsOutPaise: 0,
      netPaise: rs(187_000),
    });
    expect(await cashFlowFor(owner, { from: EVENT_DAY, to: EVENT_DAY })).toMatchObject({ netPaise: 0 });
    expect((await centralFigures(owner, { from: today, to: today })).vendorPaymentsPaise).toBe(rs(70_000));
  });

  it("the chart shows what the monthly report shows", async () => {
    await threeBookings();
    const [point] = await monthlyFigures(owner, EVENT_DAY, EVENT_DAY);
    expect(point!.revenuePaise).toBe((await netProfitFor(owner, { from: EVENT_DAY, to: EVENT_DAY })).revenuePaise);
  });

  it("what is still open is the same in the lists and in the figures", async () => {
    const coming = await threeBookings();
    const accounts = await openCustomerAccounts(owner, today);
    const all = await netProfitFor(owner, ALL, "projection");
    expect(accounts.find((a) => a.bookingId === coming)).toMatchObject({ outstandingPaise: rs(140_000), dueOn: EVENT_DAY, overdue: false });
    expect(customersStillPay(accounts)).toBe(all.customerDuePaise);
    expect(accounts.filter((a) => a.outstandingPaise < 0).map((a) => a.outstandingPaise)).toEqual([-rs(20_000)]);
    expect(all.owedToCustomersPaise).toBe(rs(20_000));
    expect(vendorsStillGet(await openVendorAccounts(owner))).toBe(all.vendorDuePaise);
    expect(all.vendorDuePaise).toBe(rs(150_000));
  });
});

describe("reminders to pay (§17.4)", () => {
  it("go to the customer once before the last day, and to the owner once after it", async () => {
    const booking = await agreed();
    const at6 = (day: string) => new Date(`${day}T06:00:00Z`);
    await runDailyJob(owner, at6(addDays(EVENT_DAY, -2)));
    expect(await told(me), "an accepted price without an advance is not a debt").not.toContain("paymentDue");
    await pay(owner, booking, "50000");
    await runDailyJob(owner, at6(addDays(EVENT_DAY, -4)));
    expect(await told(me)).not.toContain("paymentDue");
    await runDailyJob(owner, at6(addDays(EVENT_DAY, -3)));
    await runDailyJob(owner, at6(addDays(EVENT_DAY, -2)));
    expect((await told(me)).filter((t) => t === "paymentDue")).toHaveLength(1);
    expect(await told(owner)).not.toContain("paymentOverdue");
    await runDailyJob(owner, at6(addDays(EVENT_DAY, 1)));
    await runDailyJob(owner, at6(addDays(EVENT_DAY, 2)));
    expect((await told(owner)).filter((t) => t === "paymentOverdue")).toHaveLength(1);
    expect((await openCustomerAccounts(owner, addDays(EVENT_DAY, 1)))[0]).toMatchObject({ overdue: true });
  });

  it("have a text for WhatsApp with the amount, the day and the page to pay on", async () => {
    const booking = await agreed();
    const text = await paymentReminderText(owner, {
      bookingId: booking, customer: { name: "Test Customer", phone: "+919876543210", registered: true }, asks: "balance", amountPaise: rs(140_000), dueOn: EVENT_DAY, today,
    });
    expect(text.message).toContain(formatINR(rs(140_000)));
    expect(text.message).toContain(`/account/bookings/${booking}/payments`);
    expect(text.href).toMatch(/^https:\/\/wa\.me\/919876543210\?text=/);
    const guest = await paymentReminderText(owner, { bookingId: booking, customer: { name: "Test", phone: "", registered: false }, asks: "advance", amountPaise: rs(50_000), dueOn: null, today });
    expect(guest.href).toBeNull();
    expect(guest.message).not.toContain("http");
  });
});

describe("referrals (ADM-05)", () => {
  let friend: TestCustomer;
  const rules = async (enabled: boolean, rewardKind: "discount" | "payout" = "payout") =>
    saveReferralSettings(owner, referralSettings.parse({ enabled, rewardKind, reward: enabled ? rs(2_000) : null, version: (await getReferralSettings(owner)).version }));
  /** `me` comes because of `friend`, and has an event that is over. */
  async function broughtByFriend(kind: "discount" | "payout"): Promise<void> {
    await rules(true, kind);
    await enterCode(me, await giveCode(friend));
    const booking = await agreed();
    await withVendor(booking);
    await pay(owner, booking, "190000");
    await complete(booking);
  }
  const reward = async () => (await listReferrals(owner))[0]!;

  beforeEach(async () => {
    friend = await newCustomer(owner);
    // The same phone would be the same person with a second account.
    await Customer.collection.updateOne({ _id: friend.customerId }, { $set: { phone: "+919830099999", phoneDigits: "9830099999" } });
    await rules(false);
  });

  it("are off until the owner names a reward", async () => {
    expect(await getReferralRules(owner)).toBeNull();
    await expect(giveCode(friend)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(referralSettings.safeParse({ enabled: true, rewardKind: "payout", reward: null, version: 0 }).success).toBe(false);
  });

  it("take a code once, from a new customer, and never their own", async () => {
    await rules(true);
    const code = await giveCode(friend);
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect(await giveCode(friend), "it stays the same").toBe(code);
    await expect(enterCode(friend, code)).rejects.toMatchObject({ fieldErrors: { code: "referral.errors.own" } });
    const twin = await newCustomer(owner);
    await expect(enterCode(me, await giveCode(twin)), "the same phone").rejects.toMatchObject({ fieldErrors: { code: "referral.errors.own" } });
    await expect(enterCode(me, "ZZZZZZ")).rejects.toMatchObject({ fieldErrors: { code: "referral.errors.unknown" } });
    await enterCode(me, code);
    await expect(enterCode(me, code)).rejects.toMatchObject({ fieldErrors: { code: "referral.errors.twice" } });
    expect(await getMyReferrals(friend)).toMatchObject({ code, friends: [{ state: "waiting", rewardPaise: rs(2_000) }] });
    expect(JSON.stringify(await getMyReferrals(friend)), "a friend is never named").not.toContain("Test Customer");
    expect(await countRewardsToDecide(owner)).toBe(0);
    await expect(approveReward(owner, { ...(await reward()), bookingId: "" }), "the event is not over").rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
  });

  it("paid out: count once as a commission, and wait again when it is made void", async () => {
    await broughtByFriend("payout");
    expect(await countRewardsToDecide(owner)).toBe(1);
    const before = (await netProfitFor(owner, ALL)).netProfitPaise;
    const row = await reward();
    const results = await Promise.allSettled([approveReward(owner, { ...row, bookingId: "" }), approveReward(owner, { ...row, bookingId: "" })]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await Commission.countDocuments({ status: "due", amountPaise: rs(2_000) })).toBe(1);
    expect((await netProfitFor(owner, ALL)).netProfitPaise).toBe(before - rs(2_000));
    expect(await Referral.findOne().lean()).toMatchObject({ status: "approved", refundId: null });
    const paidBy = (await Commission.findOne().lean())!;
    await voidCommission(owner, { id: paidBy._id.toHexString(), reason: "Mistake" });
    expect(await reward()).toMatchObject({ state: "checking" });
    expect((await netProfitFor(owner, ALL)).netProfitPaise).toBe(before);
  });

  it("as a discount: lower one open booking of the person who told, and nothing else", async () => {
    await broughtByFriend("discount");
    const row = await reward();
    expect(row.bookings, "they have no booking yet").toEqual([]);
    const stranger = (await caseOf((await Payment.findOne().lean())!.bookingId.toHexString()))._id.toHexString();
    await expect(approveReward(owner, { ...row, bookingId: stranger })).rejects.toMatchObject({ fieldErrors: { bookingId: "money.errors.rewardBooking" } });
    const mine = me;
    me = friend;
    const theirs = await agreed();
    me = mine;
    await pay(owner, theirs, "50000");
    expect((await reward()).bookings.map((b) => b.id)).toEqual([theirs]);
    await approveReward(owner, { ...(await reward()), bookingId: theirs });
    expect(await figures(theirs)).toMatchObject({ priceReductionPaise: rs(2_000), outstandingPaise: rs(138_000) });
    expect(await Commission.countDocuments()).toBe(0);
    await voidPayment(owner, { id: (await lastPayment()).id, reason: "Mistake" });
    expect(await reward()).toMatchObject({ state: "checking" });
  });

  it("can be refused with a reason that only the owner sees", async () => {
    await broughtByFriend("payout");
    await rejectReward(owner, { ...(await reward()), reason: "Same family" });
    expect(await getMyReferrals(friend)).toMatchObject({ friends: [{ state: "rejected" }] });
    expect(JSON.stringify(await getMyReferrals(friend))).not.toContain("Same family");
    expect(await Commission.countDocuments()).toBe(0);
  });
});
