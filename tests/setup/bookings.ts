import { randomUUID } from "node:crypto";
import type { Types } from "mongoose";
import { addDays, toLocalDate } from "@/core/dates";
import { newRequestKey } from "@/core/money-form";
import type { ServiceKey } from "@/core/service-types";
import type { BusinessContext } from "@/lib/db/scoped";
import { TrackerUpdate, VendorAssignment } from "@/modules/assignments/model";
import { requestQuotes } from "@/modules/assignments/service";
import { Booking, BookingSnapshot, CalendarBlock, ChangeRequest, StatusHistory } from "@/modules/bookings/model";
import { findCaseChoices } from "@/modules/bookings/queries";
import { Commission } from "@/modules/commissions/model";
import { Customer } from "@/modules/customers/model";
import { Enquiry } from "@/modules/enquiries/model";
import { ownerEnquiryForm, quickQuoteForm } from "@/modules/enquiries/schema";
import { recordEnquiry, submitQuickQuote } from "@/modules/enquiries/service";
import { Expense } from "@/modules/expenses/model";
import { ReminderKey } from "@/modules/notifications/model";
import { Payment } from "@/modules/payments/model";
import { paymentForm } from "@/modules/payments/schema";
import { recordPayment } from "@/modules/payments/service";
import { Quotation, QuotationRevision } from "@/modules/quotations/model";
import { getQuotation } from "@/modules/quotations/queries";
import type { QuoteInput } from "@/modules/quotations/schema";
import { answerQuotation, saveDraft, sendDraft, startDraft } from "@/modules/quotations/service";
import { Referral } from "@/modules/referrals/model";
import { VendorPayment } from "@/modules/vendorPayments/model";
import { Vendor, VendorAvailability } from "@/modules/vendors/model";
import { registerCustomer, registerVendor, setVendorStatus } from "./auth";
import type { TestOwner } from "./pricing";

/** Small steps of the journey of one booking, for the tests of Phase 7 and later. */
export const EVENT_DAY = addDays(toLocalDate(), 60);

const MODELS = [
  Booking, StatusHistory, Enquiry, Quotation, QuotationRevision, BookingSnapshot, ChangeRequest, CalendarBlock,
  VendorAssignment, TrackerUpdate, VendorAvailability, Payment, ReminderKey,
  VendorPayment, Commission, Expense, Referral,
];
export async function clearBookings(): Promise<void> {
  await Promise.all(MODELS.map((m) => m.init()));
  for (const m of MODELS) await m.collection.deleteMany({});
}

/** The category of the "mandap" service, which the tests give a price. */
const decoration = <C extends { slug: string }>(categories: C[]): C => categories.find((c) => c.slug === "decoration")!;

export type TestCustomer = TestOwner & { customerId: Types.ObjectId; email: string };
export async function newCustomer(ctx: BusinessContext): Promise<TestCustomer> {
  const { userId, email } = await registerCustomer(ctx);
  const row = (await Customer.findOne({ userId }).lean())!;
  return { businessId: ctx.businessId, userId, customerId: row._id, email };
}

export type TestVendor = TestOwner & { vendorId: Types.ObjectId; email: string };
export async function newVendor(ctx: BusinessContext, serviceKeys: ServiceKey[], businessName = "Test Flowers"): Promise<TestVendor> {
  const { userId, email } = await registerVendor(ctx);
  await setVendorStatus(userId, "approved");
  await Vendor.collection.updateOne({ userId }, { $set: { serviceKeys, businessName, businessNameLower: businessName.toLowerCase() } });
  const row = (await Vendor.findOne({ userId }).lean())!;
  return { businessId: ctx.businessId, userId, vendorId: row._id, email };
}

/** The customer sends the quick quote form of the website; returns the id of the booking. */
export async function quickQuote(me: TestCustomer, over: object = {}): Promise<string> {
  const { eventTypes, categories } = await findCaseChoices(me);
  await submitQuickQuote(
    me,
    quickQuoteForm.parse({
      eventType: eventTypes[0]!.slug, date: EVENT_DAY, place: "Salt Lake, Kolkata", guests: "80", services: [decoration(categories).slug],
      service: "", theme: "", vendors: [], dishes: [], message: "", name: "Test Customer", phone: "9830012345", email: "", locale: "en",
      website: "", elapsedMs: 9000, key: randomUUID(), ...over,
    }),
    me,
  );
  return (await Booking.findOne({ customerId: me.customerId }).sort({ _id: -1 }).lean())!._id.toHexString();
}

/** The owner writes down a request, which is then under review. */
export async function ownerCase(owner: TestOwner, me: TestCustomer, date = EVENT_DAY): Promise<string> {
  const { eventTypes, categories } = await findCaseChoices(owner);
  return recordEnquiry(
    owner,
    ownerEnquiryForm.parse({
      customerId: me.customerId.toHexString(), name: "", phone: "", email: "", locale: "en", eventTypeId: eventTypes[0]!.id,
      date, place: "Howrah", guests: "80", categoryIds: [decoration(categories).id], message: "", key: newRequestKey(),
    }),
  );
}

/** Fills the draft of a booking and sends it; returns the id of the quotation. */
export async function sendQuotation(owner: TestOwner, bookingId: string, serviceId: string, part: Partial<QuoteInput> = {}): Promise<string> {
  const id = await startDraft(owner, { bookingId, changeRequestId: "" });
  const row = (await getQuotation(owner, id))!;
  await saveDraft(owner, { revisionId: id, version: row.version, input: { ...row.input, services: [{ serviceId, ruleId: "", qty: null }], ...part } });
  const saved = (await getQuotation(owner, id))!;
  await sendDraft(owner, { revisionId: id, version: saved.version, expectedTotalPaise: saved.preview!.totals!.totalPaise });
  return id;
}

export const accept = (me: TestCustomer, revisionId: string) =>
  answerQuotation(me, { userId: me.userId, customerId: me.customerId }, { revisionId, action: "accept" });

export const payment = (bookingId: string, rupees: string, over: object = {}) =>
  paymentForm.parse({
    bookingId, kind: "advance", amount: Number(rupees) * 100, paidOn: toLocalDate(), method: "cash", reference: "", notes: "",
    sameReferenceOk: false, overpaymentOk: false, ...over,
  });
export const pay = (owner: TestOwner, bookingId: string, rupees: string, over: object = {}, key: string = newRequestKey()) =>
  recordPayment(owner, key, payment(bookingId, rupees, over));

export const ask = (owner: TestOwner, bookingId: string, vendors: TestVendor[], serviceKeys: ServiceKey[]) =>
  requestQuotes(owner, { bookingId, vendorIds: vendors.map((v) => v.vendorId.toHexString()), serviceKeys, message: "" });

export async function work(vendor: TestVendor) {
  const row = (await VendorAssignment.findOne({ vendorId: vendor.vendorId }).sort({ _id: -1 }).lean())!;
  return { id: row._id.toHexString(), version: row.version };
}
export const workRow = async (vendor: TestVendor) => (await VendorAssignment.findOne({ vendorId: vendor.vendorId }).sort({ _id: -1 }).lean())!;
export const price = (rupees: number) => ({ rows: [{ label: "Everything", amountPaise: rupees * 100 }], notes: "", validUntil: "" });
export const caseOf = async (id: string) => (await Booking.findById(id).lean())!;
