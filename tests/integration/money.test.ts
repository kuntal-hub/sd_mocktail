import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Types } from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, toLocalDate } from "@/core/dates";
import { parseRupees } from "@/core/money";
import { newRequestKey } from "@/core/money-form";
import type { StorageProvider } from "@/lib/storage";
import { ensureBusiness } from "@/modules/business/service";
import { Expense } from "@/modules/expenses/model";
import { allExpenses, expenseSummary, getExpense, listExpenses } from "@/modules/expenses/queries";
import { expenseForm } from "@/modules/expenses/schema";
import { addExpense, addExpensePayment, attachBill, voidExpense } from "@/modules/expenses/service";
import { MediaAsset } from "@/modules/media/model";
import { startUpload } from "@/modules/media/service";
import { Partner, PartnerLedgerEntry, PartnerShareAgreement, ProfitDistribution } from "@/modules/partnership/model";
import { getPartner, listAgreements, listLedger, listPartners } from "@/modules/partnership/queries";
import { agreementForm, ledgerForm, partnerForm } from "@/modules/partnership/schema";
import {
  addAgreement,
  addLedgerEntry,
  confirmDistribution,
  prepareDistribution,
  previewDistribution,
  savePartner,
  settlePartner,
  voidAgreement,
  voidDistribution,
  voidLedgerEntry,
} from "@/modules/partnership/service";
import * as reports from "@/modules/reports/queries";
import { AuditLog, Counter, IdempotencyKey } from "@/modules/system/model";

/** EXP-02, EXP-03, PTR-01 to PTR-06, PAY-07, PAY-08: the owner's money records. */
const state = vi.hoisted(() => ({ storage: null as unknown }));
vi.mock("@/lib/storage", async (original) => ({
  ...(await original<object>()),
  getStorage: () => state.storage,
}));
vi.mock("@/modules/reports/queries", async (original) => {
  const real = await original<typeof reports>();
  return { ...real, netProfitFor: vi.fn(real.netProfitFor) };
});

const today = toLocalDate();
const yesterday = addDays(today, -1);
const lastYear = `${Number(today.slice(0, 4)) - 1}`;
const models = [
  Expense,
  Partner,
  PartnerLedgerEntry,
  PartnerShareAgreement,
  ProfitDistribution,
  MediaAsset,
  AuditLog,
  Counter,
  IdempotencyKey,
];

type Owner = { businessId: Types.ObjectId; userId: Types.ObjectId };
let owner: Owner;
let root: string;
let storage: StorageProvider;

beforeAll(async () => {
  owner = { businessId: (await ensureBusiness()).businessId, userId: new Types.ObjectId() };
  await Promise.all(models.map((m) => m.init()));
  root = await mkdtemp(path.join(tmpdir(), "sd-bills-"));
  const { createLocalProvider } = await import("@/lib/storage/local");
  storage = createLocalProvider({ root, secret: "s" });
  state.storage = storage;
});
afterAll(async () => rm(root, { recursive: true, force: true }));
beforeEach(async () => {
  for (const m of models) await m.collection.deleteMany({});
});

const partner = (name: string, active = true) =>
  savePartner(
    owner,
    partnerForm.parse({ id: "", name, phone: "", email: "", joinedOn: `${lastYear}-01-01`, active, notes: "", version: 0 }),
  );

/** Amounts are written in rupees here, as people read them. */
const paise = (value: unknown) => (typeof value === "string" ? parseRupees(value) : value);

const expenseInput = ({ amount = "1200", paidAmount = null, ...over }: Record<string, unknown> = {}) =>
  expenseForm.parse({
    category: "transport",
    description: "Van for the event",
    amount: paise(amount),
    date: today,
    paid: "paid",
    paidAmount: paise(paidAmount),
    paidOn: today,
    method: "cash",
    partnerId: "",
    notes: "",
    billAssetId: "",
    bookingId: "",
    doubleCountOk: false,
    ...over,
  });

const entry = (partnerId: string, type: "contribution" | "withdrawal", amount: string) =>
  ledgerForm.parse({ partnerId, type, amount: paise(amount), date: today, method: "upi", ref: "", notes: "" });

const shares = (effectiveFrom: string, list: [string, string][]) =>
  agreementForm.parse({ effectiveFrom, shares: list.map(([partnerId, percent]) => ({ partnerId, percent })), note: "" });

const balance = async (id: string) => (await getPartner(owner, id))?.totals.balancePaise;
const filter = { from: null, to: null, category: null };

describe("expenses (EXP-02, EXP-03)", () => {
  it("numbers each expense and shows its date, category and payment status", async () => {
    const paid = await addExpense(owner, newRequestKey(), expenseInput());
    await addExpense(owner, newRequestKey(), expenseInput({ paid: "unpaid", category: "staff", amount: "500", date: yesterday }));
    await addExpense(owner, newRequestKey(), expenseInput({ paid: "part_paid", paidAmount: "250.50", amount: "1000", category: "staff" }));
    const { items } = await listExpenses(owner, { filter, status: "active", page: 1 });
    const year = today.slice(0, 4);
    expect(items.map((i) => [i.number, i.category, i.date, i.paymentStatus, i.duePaise])).toEqual([
      [`SD-EX-${year}-0003`, "staff", today, "part_paid", 749_50],
      [`SD-EX-${year}-0001`, "transport", today, "paid", 0],
      [`SD-EX-${year}-0002`, "staff", yesterday, "unpaid", 500_00],
    ]);
    expect((await getExpense(owner, paid))?.payments).toEqual([
      { amountPaise: 1200_00, date: today, method: "cash", partner: null },
    ]);
  });

  it("adds up by date range and category", async () => {
    await addExpense(owner, newRequestKey(), expenseInput({ amount: "100" }));
    await addExpense(owner, newRequestKey(), expenseInput({ amount: "40", category: "staff" }));
    await addExpense(owner, newRequestKey(), expenseInput({ amount: "7", date: `${lastYear}-05-05` }));
    const thisYear = await expenseSummary(owner, { ...filter, from: yesterday, to: today });
    expect(thisYear).toMatchObject({ count: 2, totalPaise: 140_00, byCategory: [{ category: "transport" }, { category: "staff" }] });
    expect(await expenseSummary(owner, { ...filter, category: "staff" })).toMatchObject({ count: 1, totalPaise: 40_00 });
  });

  it("saves one expense however often the same form is sent", async () => {
    const key = newRequestKey();
    const first = await addExpense(owner, key, expenseInput());
    expect(await addExpense(owner, key, expenseInput())).toBe(first);
    expect(await Expense.countDocuments()).toBe(1);
  });

  it("refuses dates in the future, zero, and a part payment that is not a part", async () => {
    const tomorrow = addDays(today, 1);
    await expect(addExpense(owner, newRequestKey(), expenseInput({ date: tomorrow }))).rejects.toMatchObject({
      fieldErrors: { date: "money.errors.futureDate" },
    });
    await expect(addExpense(owner, newRequestKey(), expenseInput({ paidOn: tomorrow }))).rejects.toMatchObject({
      fieldErrors: { paidOn: "money.errors.futureDate" },
    });
    expect(() => expenseInput({ amount: "0" })).toThrow("money.errors.zero");
    expect(() => expenseInput({ paid: "part_paid", paidAmount: "1200" })).toThrow("money.errors.partMissing");
    expect(() => expenseInput({ paid: "part_paid", paidAmount: null })).toThrow("validation.money");
  });

  it("adds later payments, never more than is due and never from an old page", async () => {
    const id = await addExpense(owner, newRequestKey(), expenseInput({ paid: "unpaid" }));
    const pay = (amount: number, version: number) =>
      addExpensePayment(owner, { id, version, amount, paidOn: today, method: "upi", partnerId: "" });
    await expect(pay(1200_01, 0)).rejects.toMatchObject({ fieldErrors: { amount: "money.errors.moreThanDue" } });
    await pay(700_00, 0);
    await expect(pay(100_00, 0)).rejects.toMatchObject({ code: "CONFLICT" });
    await pay(500_00, 1);
    expect(await getExpense(owner, id)).toMatchObject({ paymentStatus: "paid", paidPaise: 1200_00 });
  });

  it("voids with a reason, out of the totals but still on record", async () => {
    const id = await addExpense(owner, newRequestKey(), expenseInput());
    await voidExpense(owner, { id, reason: "Entered twice" });
    await expect(voidExpense(owner, { id, reason: "again" })).rejects.toMatchObject({ messageKey: "money.errors.alreadyVoid" });
    expect(await expenseSummary(owner, filter)).toMatchObject({ count: 0, totalPaise: 0 });
    expect((await listExpenses(owner, { filter, status: "active", page: 1 })).items).toEqual([]);
    expect(await allExpenses(owner, filter)).toMatchObject([{ status: "void", voidReason: "Entered twice" }]);
    await expect(
      addExpensePayment(owner, { id, version: 1, amount: 1, paidOn: today, method: "upi", partnerId: "" }),
    ).rejects.toMatchObject({ messageKey: "money.errors.alreadyVoid" });
  });

  it("cannot be deleted or rewritten, not even by mistake in code (PAY-08)", async () => {
    const id = await addExpense(owner, newRequestKey(), expenseInput());
    await expect(Expense.deleteOne({ _id: id })).rejects.toThrow("never delete");
    await expect(Expense.deleteMany({})).rejects.toThrow("never delete");
    await Expense.updateOne({ _id: id }, { $set: { amountPaise: 1 } }).catch(() => {});
    expect((await getExpense(owner, id))?.amountPaise).toBe(1200_00);
  });

  it("belongs to one business", async () => {
    const id = await addExpense(owner, newRequestKey(), expenseInput());
    const other = { businessId: new Types.ObjectId(), userId: owner.userId };
    expect(await getExpense(other, id)).toBeNull();
    await expect(voidExpense(other, { id, reason: "x" })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("keeps the bill private and attaches it once", async () => {
    const body = new TextEncoder().encode("%PDF-1.7 bill");
    const files = { ...owner, ownerKind: "business" as const, ownerId: owner.businessId };
    const upload = async () => {
      const { assetId } = await startUpload(files, { purpose: "bill", name: "bill.pdf", type: "application/pdf", size: body.length });
      const asset = (await MediaAsset.findById(assetId).lean())!;
      expect(asset.visibility).toBe("private");
      await storage.put(body, { key: asset.key, contentType: "application/pdf", visibility: "private" });
      return assetId;
    };
    const id = await addExpense(owner, newRequestKey(), expenseInput());
    const bill = await upload();
    await attachBill(owner, id, bill);
    await attachBill(owner, id, bill);
    expect((await getExpense(owner, id))?.bill).toEqual({ id: bill, name: "bill.pdf" });
    await expect(attachBill(owner, id, await upload())).rejects.toMatchObject({ messageKey: "money.errors.billAttached" });
  });
});

describe("expenses a partner paid personally (PTR-05)", () => {
  it("records one expense and one credit, and voids both together", async () => {
    const ravi = await partner("Ravi");
    const id = await addExpense(owner, newRequestKey(), expenseInput({ partnerId: ravi }));
    expect(await Expense.countDocuments()).toBe(1);
    const { items } = await listLedger(owner, ravi, 1);
    expect(items).toMatchObject([{ type: "expense_paid_personally", direction: "in", amountPaise: 1200_00, expenseId: id }]);
    expect(await balance(ravi)).toBe(1200_00);
    await expect(voidLedgerEntry(owner, { id: items[0]!.id, reason: "x" })).rejects.toMatchObject({
      messageKey: "money.errors.voidExpenseInstead",
    });
    await voidExpense(owner, { id, reason: "Wrong amount" });
    expect(await balance(ravi)).toBe(0);
    expect((await listLedger(owner, ravi, 1)).items).toMatchObject([{ status: "void", voidReason: "Wrong amount" }]);
  });

  it("saves nothing at all when the partner cannot be credited", async () => {
    const left = await partner("Asha", false);
    await expect(addExpense(owner, newRequestKey(), expenseInput({ partnerId: left }))).rejects.toMatchObject({
      fieldErrors: { partnerId: "money.errors.partnerNotActive" },
    });
    expect(await Expense.countDocuments()).toBe(0);
    expect(await PartnerLedgerEntry.countDocuments()).toBe(0);
    // The number was not used up either (ID-02).
    const id = await addExpense(owner, newRequestKey(), expenseInput());
    expect((await getExpense(owner, id))?.number).toMatch(/-0001$/);
  });
});

describe("partners and their ledger (PTR-01, PTR-02)", () => {
  it("keeps contributions and withdrawals apart from revenue and expenses", async () => {
    const ravi = await partner("Ravi");
    await addLedgerEntry(owner, newRequestKey(), entry(ravi, "contribution", "5000"));
    await addLedgerEntry(owner, newRequestKey(), entry(ravi, "withdrawal", "1500"));
    expect(await listPartners(owner)).toMatchObject([
      { name: "Ravi", totals: { contributedPaise: 5000_00, withdrawnPaise: 1500_00, balancePaise: 3500_00 } },
    ]);
    expect(await reports.netProfitFor(owner, { from: null, to: null })).toMatchObject({ netProfitPaise: 0, expensesPaise: 0 });
  });

  it("records a double tap once", async () => {
    const ravi = await partner("Ravi");
    const key = newRequestKey();
    const input = entry(ravi, "contribution", "100");
    await addLedgerEntry(owner, key, input);
    await addLedgerEntry(owner, key, input);
    expect(await balance(ravi)).toBe(100_00);
  });

  it("settles to exactly zero, both ways, and only from the balance that was shown", async () => {
    const ravi = await partner("Ravi");
    await addLedgerEntry(owner, newRequestKey(), entry(ravi, "withdrawal", "300.25"));
    const settle = (balancePaise: number) =>
      settlePartner(owner, { partnerId: ravi, balancePaise, date: today, method: "cash", ref: "", notes: "" });
    await expect(settle(300_25)).rejects.toMatchObject({ code: "CONFLICT" });
    await settle(-300_25);
    expect(await balance(ravi)).toBe(0);
    await expect(settle(0)).rejects.toMatchObject({ messageKey: "money.errors.nothingToSettle" });
  });

  it("settles once when two windows try at the same moment", async () => {
    const ravi = await partner("Ravi");
    await addLedgerEntry(owner, newRequestKey(), entry(ravi, "contribution", "10"));
    const settle = () => settlePartner(owner, { partnerId: ravi, balancePaise: 1000, date: today, method: "cash", ref: "", notes: "" });
    const results = await Promise.allSettled([settle(), settle()]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await balance(ravi)).toBe(0);
  });

  it("voids an entry with a reason and keeps it in the history", async () => {
    const ravi = await partner("Ravi");
    await addLedgerEntry(owner, newRequestKey(), entry(ravi, "contribution", "10"));
    const [item] = (await listLedger(owner, ravi, 1)).items;
    await voidLedgerEntry(owner, { id: item!.id, reason: "Not received" });
    expect(await balance(ravi)).toBe(0);
    expect((await listLedger(owner, ravi, 1)).items).toMatchObject([{ status: "void", voidReason: "Not received" }]);
    await expect(PartnerLedgerEntry.deleteMany({})).rejects.toThrow("never delete");
  });

  it("writes every money change to the audit log, without names or phone numbers", async () => {
    const ravi = await partner("Ravi Kumar");
    await addLedgerEntry(owner, newRequestKey(), entry(ravi, "contribution", "10"));
    const log = await AuditLog.find().lean();
    expect(log.map((l) => l.action)).toEqual(["partner.added", "partner_ledger.contribution"]);
    expect(JSON.stringify(log)).not.toContain("Ravi");
  });
});

describe("share agreements (PTR-03)", () => {
  it("must be exactly 100%, with each partner once", async () => {
    const [a, b] = [await partner("A"), await partner("B")];
    const errors = (list: [string, string][]) => agreementForm.safeParse({ effectiveFrom: today, shares: list.map(([partnerId, percent]) => ({ partnerId, percent })), note: "" }).error?.issues.map((i) => i.message);
    expect(errors([[a, "60"], [b, "39.99"]])).toEqual(["money.errors.sharesNotWhole"]);
    expect(errors([[a, "60"], [a, "40"]])).toEqual(["money.errors.samePartner"]);
    expect(errors([[a, "0"], [b, "100"]])).toEqual(["money.errors.percent"]);
    expect(errors([[a, "33.333"], [b, "66.667"]])).toEqual(["money.errors.percent", "money.errors.percent"]);
    expect(errors([])).toEqual(["money.errors.sharesNotWhole"]);
    expect(errors([[a, "33.33"], [b, "66.67"]])).toBeUndefined();
    expect(shares(today, [[a, "100"], [b, ""]]).shares).toEqual([{ partnerId: a, percentBp: 10_000 }]);
  });

  it("there is no default: nothing is there until the owner adds one", async () => {
    await partner("A");
    expect(await listAgreements(owner)).toEqual([]);
  });

  it("has one agreement a day, and a voided one makes room", async () => {
    const a = await partner("A");
    const first = await addAgreement(owner, shares(today, [[a, "100"]]));
    await expect(addAgreement(owner, shares(today, [[a, "100"]]))).rejects.toMatchObject({
      fieldErrors: { effectiveFrom: "money.errors.dateTaken" },
    });
    await voidAgreement(owner, { id: first, reason: "Typing mistake" });
    await addAgreement(owner, shares(today, [[a, "100"]]));
    expect((await listAgreements(owner)).map((x) => x.status).sort()).toEqual(["active", "void"]);
  });

  it("takes only active partners of this business", async () => {
    const left = await partner("Left", false);
    for (const id of [left, new Types.ObjectId().toHexString()]) {
      await expect(addAgreement(owner, shares(today, [[id, "100"]]))).rejects.toMatchObject({
        fieldErrors: { shares: "money.errors.partnerNotActive" },
      });
    }
  });
});

describe("profit distribution (PTR-04, PTR-06), service only until bookings exist", () => {
  const period = { from: `${lastYear}-04-01`, to: `${lastYear}-04-30` };
  const profit = (paise: number) =>
    vi.mocked(reports.netProfitFor).mockImplementation(async () => ({ netProfitPaise: paise }) as Awaited<ReturnType<typeof reports.netProfitFor>>);
  const draft = async (amount: number) => prepareDistribution(owner, { ...period, amount });

  beforeEach(async () => {
    profit(10_000_00);
  });

  async function threePartners(): Promise<[string, string, string]> {
    const ids: [string, string, string] = [await partner("A"), await partner("B"), await partner("C")];
    await addAgreement(owner, shares(`${lastYear}-01-01`, [[ids[0], "33.33"], [ids[1], "33.33"], [ids[2], "33.34"]]));
    return ids;
  }

  it("credits each partner their share, adding up to the paisa", async () => {
    const [a, b, c] = await threePartners();
    const id = await draft(10_000_00);
    expect(await balance(a)).toBe(0);
    await confirmDistribution(owner, { id, exceedsConfirmed: false });
    const got = [await balance(a), await balance(b), await balance(c)];
    expect(got).toEqual([3333_00, 3333_00, 3334_00]);
    await expect(confirmDistribution(owner, { id, exceedsConfirmed: false })).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
    // The next one starts from what is left.
    expect(await previewDistribution(owner, { ...period, amount: 1 })).toMatchObject({ undistributedPaise: 0, exceedsUndistributed: true });
  });

  it("warns when more is shared out than was earned, and needs a yes", async () => {
    await threePartners();
    const id = await draft(10_000_01);
    await expect(confirmDistribution(owner, { id, exceedsConfirmed: false })).rejects.toMatchObject({
      messageKey: "money.errors.moreThanProfit",
    });
    expect(await PartnerLedgerEntry.countDocuments()).toBe(0);
    await confirmDistribution(owner, { id, exceedsConfirmed: true });
    expect(await ProfitDistribution.findById(id).lean()).toMatchObject({ status: "confirmed", exceedsUndistributedAcknowledged: true });
  });

  it("keeps the shares used at that time when the agreement changes later", async () => {
    const [a, b] = await threePartners();
    const id = await draft(100_00);
    await confirmDistribution(owner, { id, exceedsConfirmed: false });
    await addAgreement(owner, shares(today, [[a, "50"], [b, "50"]]));
    const saved = await ProfitDistribution.findById(id).lean();
    expect(saved?.allocations.map((x) => [x.percentBp, x.amountPaise])).toEqual([[3333, 33_33], [3333, 33_33], [3334, 33_34]]);
  });

  it("refuses a period without shares, or in which they changed", async () => {
    await expect(draft(100)).rejects.toMatchObject({ messageKey: "money.errors.sharesMissing" });
    const [a] = await threePartners();
    await addAgreement(owner, shares(`${lastYear}-04-15`, [[a, "100"]]));
    await expect(draft(100)).rejects.toMatchObject({
      messageKey: "money.errors.sharesChanged",
      values: { date: `${lastYear}-04-15` },
    });
  });

  it("asks for a new draft when the figures changed", async () => {
    await threePartners();
    const id = await draft(100);
    profit(9_000_00);
    await expect(confirmDistribution(owner, { id, exceedsConfirmed: true })).rejects.toMatchObject({
      messageKey: "money.errors.figuresChanged",
    });
    await voidDistribution(owner, { id, reason: "Figures changed" });
    expect((await ProfitDistribution.findById(id).lean())?.status).toBe("void");
  });

  it("voids with a reason, taking every credit back", async () => {
    const [a] = await threePartners();
    const id = await draft(100_00);
    await confirmDistribution(owner, { id, exceedsConfirmed: false });
    const [item] = (await listLedger(owner, a, 1)).items;
    await expect(voidLedgerEntry(owner, { id: item!.id, reason: "x" })).rejects.toMatchObject({
      messageKey: "money.errors.voidDistributionInstead",
    });
    await voidDistribution(owner, { id, reason: "Too early" });
    expect(await balance(a)).toBe(0);
    expect((await previewDistribution(owner, { ...period, amount: 1 })).undistributedPaise).toBe(10_000_00);
  });

  it("two drafts confirmed at once cannot both use the same profit unnoticed", async () => {
    await threePartners();
    const [one, two] = [await draft(10_000_00), await draft(10_000_00)];
    const results = await Promise.allSettled([one, two].map((id) => confirmDistribution(owner, { id, exceedsConfirmed: false })));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });

  it("uses the real expenses once they are there", async () => {
    const real = await vi.importActual<typeof reports>("@/modules/reports/queries");
    vi.mocked(reports.netProfitFor).mockImplementation(real.netProfitFor);
    await addExpense(owner, newRequestKey(), expenseInput({ amount: "10" }));
    expect(await reports.netProfitFor(owner, { from: today, to: today })).toMatchObject({ netProfitPaise: -10_00 });
  });
});
