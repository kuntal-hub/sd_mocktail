import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Types } from "mongoose";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as downloadModule } from "@/app/api/export/[module]/route";
import { GET as downloadBackup } from "@/app/api/export/backup/route";
import { GET as openFile } from "@/app/api/files/[assetId]/route";
import { toLocalDate } from "@/core/dates";
import { newRequestKey } from "@/core/money-form";
import type { BusinessContext } from "@/lib/db/scoped";
import { CSV_EXPORTS } from "@/modules/backup/exports";
import * as expenseActions from "@/modules/expenses/actions";
import { Expense } from "@/modules/expenses/model";
import * as commissionActions from "@/modules/commissions/actions";
import { startUploadAction } from "@/modules/media/actions";
import { MediaAsset } from "@/modules/media/model";
import * as partnerActions from "@/modules/partnership/actions";
import { Partner, PartnerLedgerEntry, PartnerShareAgreement } from "@/modules/partnership/model";
import * as paymentActions from "@/modules/payments/actions";
import * as referralActions from "@/modules/referrals/actions";
import * as vendorPaymentActions from "@/modules/vendorPayments/actions";
import { AuditLog } from "@/modules/system/model";
import { createOwner } from "@/modules/users/service";
import { clearAccounts, headersFor, registerCustomer, registerVendor, setupBusiness, setVendorStatus } from "../setup/auth";

/** SEC-01 to SEC-03: expenses, partners and exports are for the owner and nobody else. */
const state = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({
  headers: async () => state.headers,
  cookies: async () => ({ set: () => {}, toString: () => state.headers.get("cookie") ?? "" }),
}));
vi.mock("next/cache", () => ({ refresh: () => {} }));
vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);

const today = toLocalDate();
const OWNER = { name: "Owner", email: "owner@example.com", password: "owner password 1" };
const id = new Types.ObjectId().toHexString();
const money = { date: today, method: "cash", ref: "", notes: "" };

/** Valid input for every action, so a refusal is about who asks and not about what was sent. */
const INPUT: Record<string, unknown[]> = {
  addExpenseAction: [
    newRequestKey(),
    {
      category: "staff",
      description: "Helpers",
      amount: 100_00,
      date: today,
      paid: "paid",
      paidAmount: null,
      paidOn: today,
      method: "cash",
      partnerId: "",
      notes: "",
      billAssetId: "",
      bookingId: "",
      doubleCountOk: false,
    },
  ],
  addExpensePaymentAction: [{ id, version: 0, amount: 1, paidOn: today, method: "cash", partnerId: "" }],
  attachBillAction: [{ id, assetId: id }],
  voidExpenseAction: [{ id, reason: "x" }],
  savePartnerAction: [{ id: "", name: "Ravi", phone: "", email: "", joinedOn: today, active: true, notes: "", version: 0 }],
  addAgreementAction: [{ effectiveFrom: today, shares: [{ partnerId: id, percent: "100" }], note: "" }],
  voidAgreementAction: [{ id, reason: "x" }],
  addLedgerEntryAction: [newRequestKey(), { partnerId: id, type: "contribution", amount: 1, ...money }],
  settlePartnerAction: [{ partnerId: id, balancePaise: 1, ...money }],
  voidLedgerEntryAction: [{ id, reason: "x" }],
  prepareDistributionAction: [{ from: "2026-01-01", to: "2026-01-31", amount: 1 }],
  confirmDistributionAction: [{ id, exceedsConfirmed: true }],
  voidDistributionAction: [{ id, reason: "x" }],
  saveReferralSettingsAction: [{ enabled: true, rewardKind: "payout", reward: 1, version: 0 }],
  approveRewardAction: [{ id, version: 0, bookingId: "" }],
  rejectRewardAction: [{ id, version: 0, reason: "x" }],
  recordPaymentAction: [
    newRequestKey(),
    { bookingId: id, kind: "advance", amount: 1, paidOn: today, method: "cash", reference: "", notes: "", sameReferenceOk: false, overpaymentOk: false },
  ],
  verifyPaymentAction: [{ id, version: 0, sameReferenceOk: true, overpaymentOk: true }],
  rejectPaymentAction: [{ id, version: 0, reason: "x" }],
  recordRefundAction: [newRequestKey(), { bookingId: id, kind: "overpayment", paid: true, amount: 1, paidOn: today, method: "cash", reference: "", reason: "x" }],
  voidPaymentAction: [{ id, reason: "x" }],
  recordVendorPaymentAction: [
    newRequestKey(),
    { assignmentId: id, type: "payment", kind: "advance", amount: 1, paidOn: today, method: "cash", reference: "", notes: "", overAgreedOk: false },
  ],
  settleVendorAction: [{ assignmentId: id, version: 0, amount: 0 }],
  voidVendorPaymentAction: [{ id, reason: "x" }],
  addCommissionAction: [newRequestKey(), { basis: "fixed", bookingId: id, direction: "payable", vendorId: "", partyName: "x", dueDate: "", notes: "", amount: 1, rate: "", base: "" }],
  markCommissionPaidAction: [{ id, version: 0, paidOn: today, method: "cash", reference: "" }],
  voidCommissionAction: [{ id, reason: "x" }],
};
type Action = (...input: unknown[]) => Promise<{ ok: boolean; error?: { code: string } }>;
const { submitPaymentAction, ...ownerPayments } = paymentActions;
const { giveCodeAction, enterCodeAction, ...ownerReferrals } = referralActions;
const ACTIONS = Object.entries({ ...expenseActions, ...partnerActions, ...ownerPayments, ...vendorPaymentActions, ...commissionActions, ...ownerReferrals }) as unknown as [string, Action][];

let ctx: BusinessContext;
beforeAll(async () => {
  ctx = await setupBusiness();
  await Promise.all([Expense, Partner, PartnerLedgerEntry, PartnerShareAgreement, MediaAsset, AuditLog].map((m) => m.init()));
});
beforeEach(async () => {
  await clearAccounts();
  for (const m of [Expense, Partner, PartnerLedgerEntry, PartnerShareAgreement, MediaAsset, AuditLog]) {
    await m.collection.deleteMany({});
  }
  state.headers = new Headers();
});

const PEOPLE = {
  "a visitor": async () => new Headers(),
  "a customer": async () => headersFor((await registerCustomer(ctx)).email),
  "an approved vendor": async () => {
    const vendor = await registerVendor(ctx);
    await setVendorStatus(vendor.userId, "approved");
    return headersFor(vendor.email);
  },
};
const download = (name: string) =>
  downloadModule(new Request(`http://localhost/api/export/${name}?period=all`), { params: Promise.resolve({ module: name }) });

describe.each(Object.entries(PEOPLE))("%s", (who, signIn) => {
  const code = who === "a visitor" ? "UNAUTHENTICATED" : "NOT_FOUND";
  const status = who === "a visitor" ? 401 : 404;
  beforeEach(async () => {
    state.headers = await signIn();
  });

  it("is refused by every expense and partner action", async () => {
    expect(ACTIONS.map(([name]) => name).sort()).toEqual(Object.keys(INPUT).sort());
    for (const [name, action] of ACTIONS) {
      expect(await action(...INPUT[name]!), name).toMatchObject({ ok: false, error: { code } });
    }
    expect(await Expense.countDocuments()).toBe(0);
    expect(await Partner.countDocuments()).toBe(0);
  });

  it("can say \"I have paid\" only as a customer, and only for their own booking", async () => {
    const input = { bookingId: id, amount: 1, paidOn: today, reference: "UTR123456", proofAssetId: "" };
    expect(await submitPaymentAction(newRequestKey(), input)).toMatchObject({ ok: false, error: { code } });
    expect(await giveCodeAction(), "referrals are off").toMatchObject({ ok: false, error: { code } });
    expect(await enterCodeAction({ code: "ABCDEF" })).toMatchObject({ ok: false, error: { code } });
  });

  it("gets no export and no backup", async () => {
    for (const { key } of CSV_EXPORTS) {
      const response = await download(key);
      expect([key, response.status, await response.text()]).toEqual([key, status, ""]);
    }
    const backup = await downloadBackup();
    expect([backup.status, await backup.text()]).toEqual([status, ""]);
    expect(await AuditLog.countDocuments({ category: "export" })).toBe(0);
  });

  it("cannot upload a bill or open one", async () => {
    const started = await startUploadAction({ purpose: "bill", name: "bill.pdf", type: "application/pdf", size: 10 });
    expect(started.ok).toBe(false);
    const { insertedId } = await MediaAsset.collection.insertOne({
      businessId: ctx.businessId,
      ownerKind: "business",
      ownerId: ctx.businessId,
      purpose: "bill",
      visibility: "private",
      key: "bills/x.pdf",
      provider: "local",
      status: "ready",
      archivedAt: null,
      isDemo: false,
    });
    const response = await openFile(new Request("http://localhost"), {
      params: Promise.resolve({ assetId: insertedId.toHexString() }),
    });
    expect(response.status).toBe(status);
    expect(response.headers.get("location")).toBeNull();
  });
});

describe("the owner", () => {
  beforeEach(async () => {
    await createOwner(ctx, OWNER);
    state.headers = await headersFor(OWNER.email, OWNER.password);
  });

  it("can use them, and every download is in the audit log", async () => {
    expect(await expenseActions.addExpenseAction(...(INPUT.addExpenseAction as [unknown, unknown]))).toMatchObject({
      ok: true,
      data: { billSaved: true },
    });
    const csv = await download("expenses");
    expect(csv.status).toBe(200);
    expect(csv.headers.get("content-disposition")).toBe(`attachment; filename="expenses-${today}.csv"`);
    expect(csv.headers.get("cache-control")).toContain("no-store");
    expect(await csv.text()).toContain("Helpers");
    const backup = await downloadBackup();
    expect(await backup.text()).toContain('"end":true');
    expect((await download("users")).status).toBe(404);
    const log = await AuditLog.find({ category: "export" }).sort({ at: 1, _id: 1 }).lean();
    expect(log.map((l) => l.action)).toEqual(["expenses.downloaded", "backup.downloaded"]);
  });

  it("saves the expense and says so when only its bill is missing", async () => {
    const input = INPUT.addExpenseAction![1] as object;
    expect(await expenseActions.addExpenseAction(newRequestKey(), { ...input, billAssetId: id })).toMatchObject({
      ok: true,
      data: { billSaved: false },
    });
    expect(await Expense.countDocuments()).toBe(1);
  });
});

it("no public, customer or vendor file uses the money modules (SEC-03)", () => {
  const src = fileURLToPath(new URL("../../src/", import.meta.url));
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const full = path.join(dir, name);
      return statSync(full).isDirectory() ? files(full) : [full];
    });
  const using = files(src)
    .filter((f) => /@\/modules\/(expenses|partnership|reports|backup|commissions)\/|components\/admin\/owner-messages/.test(readFileSync(f, "utf8")))
    .map((f) => path.relative(src, f).replaceAll("\\", "/"));
  // bookings/money.ts adds up what a booking leaves for the owner. Only the files below may use it.
  const allowed = /^(app\/admin\/|app\/api\/export\/|app\/print\/report\/|modules\/(expenses|partnership|reports|backup|commissions)\/|modules\/bookings\/money\.ts$|modules\/referrals\/rewards\.ts$)/;
  expect(using.length).toBeGreaterThan(5);
  expect(using.filter((f) => !allowed.test(f))).toEqual([]);

  const sums = files(src)
    .filter((f) => /modules\/bookings\/money"/.test(readFileSync(f, "utf8")) || (/modules.bookings.[^\\/]+$/.test(f) && /"\.\/money"/.test(readFileSync(f, "utf8"))))
    .map((f) => path.relative(src, f).replaceAll("\\", "/"));
  // The two services return nothing of it: they decide whether an advance is enough or a refund is owed.
  const owners = /^(app\/admin\/|modules\/(reports|backup|commissions)\/|modules\/bookings\/stages\.ts$|modules\/payments\/service\.ts$)/;
  expect(sums.length).toBeGreaterThan(2);
  expect(sums.filter((f) => !owners.test(f))).toEqual([]);
});
