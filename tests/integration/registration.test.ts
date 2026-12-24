import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { BusinessContext } from "@/lib/db/scoped";
import { Customer } from "@/modules/customers/model";
import { EmailLog } from "@/modules/notifications/model";
import { AuditLog } from "@/modules/system/model";
import { Account, PendingRegistration, User } from "@/modules/users/model";
import { findPendingRegistration } from "@/modules/users/queries";
import {
  completeRegistration,
  resendRegistrationCode,
  startRegistration,
} from "@/modules/users/service";
import { Vendor } from "@/modules/vendors/model";
import {
  clearAccounts,
  customerData,
  lastCode,
  outbox,
  PASSWORD,
  registerCustomer,
  registerVendor,
  setupBusiness,
  vendorData,
} from "../setup/auth";

vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);

let ctx: BusinessContext;
beforeAll(async () => {
  ctx = await setupBusiness();
});
beforeEach(clearAccounts);

const failure = (p: Promise<unknown>) =>
  p.then(
    () => "no error",
    (e: { messageKey?: string }) => e.messageKey ?? String(e),
  );
const wrong = (code: string) => (code === "000000" ? "111111" : "000000");
const start = (email: string, locale: "en" | "bn" = "en") =>
  startRegistration(ctx, { role: "customer", data: customerData(email) }, locale);

describe("registration (CUS-01, VEN-01, D-092)", () => {
  it("creates nothing until the emailed code is entered", async () => {
    const { token } = await start("a@example.com", "bn");
    expect(await User.countDocuments()).toBe(0);
    expect(await Customer.countDocuments()).toBe(0);
    expect(await findPendingRegistration(token)).toEqual({ email: "a@example.com", role: "customer" });

    const account = await completeRegistration(ctx, token, lastCode("a@example.com"));
    const user = await User.findById(account.userId).lean();
    expect(user).toMatchObject({ role: "customer", emailVerified: true, phoneVerified: false, locale: "bn" });
    expect(user?.consentAt).toBeInstanceOf(Date);
    expect(user?.consentVersion).toBeTruthy();
    const customer = await Customer.findOne({ userId: account.userId }).lean();
    expect(customer).toMatchObject({ source: "self", email: "a@example.com", phoneVerified: false });
    expect(await Account.countDocuments({ userId: account.userId })).toBe(1);
    expect(await PendingRegistration.countDocuments()).toBe(0);
    expect(await AuditLog.countDocuments({ action: "account.registered", actorUserId: account.userId })).toBe(1);
  });

  it("writes the email in the person's language", async () => {
    await start("bn@example.com", "bn");
    expect(outbox.at(-1)?.subject).toMatch(/[\u0980-\u09FF]/);
    expect(outbox.at(-1)?.html).toContain('lang="bn"');
  });

  it("makes every new vendor wait for approval", async () => {
    const account = await registerVendor(ctx);
    expect(await Vendor.findOne({ userId: account.userId }).lean()).toMatchObject({
      status: "pending",
      businessName: "Test Flowers",
      serviceKeys: ["flower-decoration"],
    });
    expect(await Customer.countDocuments()).toBe(0);
  });

  it("links the profile the owner already made for this email, not one that only shares the phone", async () => {
    const base = { businessId: ctx.businessId, name: "Mrs Roy", nameLower: "mrs roy", source: "owner" as const };
    const [byEmail] = await Customer.create([{ ...base, email: "roy@example.com" }]);
    const [byPhone] = await Customer.create([{ ...base, phone: "+919830012345", phoneDigits: "919830012345" }]);
    const account = await registerCustomer(ctx, "roy@example.com");
    expect((await Customer.findById(byEmail!._id).lean())?.userId?.toHexString()).toBe(account.userId.toHexString());
    expect((await Customer.findById(byPhone!._id).lean())?.userId).toBeNull();
    expect(await Customer.countDocuments()).toBe(2);
  });

  it("allows five tries at a code, then even the right one no longer works", async () => {
    const { token } = await start("b@example.com");
    const code = lastCode("b@example.com");
    for (let i = 0; i < 5; i++) {
      expect(await failure(completeRegistration(ctx, token, wrong(code)))).toBe("auth.errors.codeInvalid");
    }
    expect(await failure(completeRegistration(ctx, token, code))).toBe("auth.errors.codeExpired");
    await resendRegistrationCode(ctx, token);
    expect((await completeRegistration(ctx, token, lastCode("b@example.com"))).email).toBe("b@example.com");
  });

  it("refuses an old code after ten minutes", async () => {
    const { token } = await start("c@example.com");
    await PendingRegistration.updateMany({}, { $set: { codeExpiresAt: new Date(Date.now() - 1000) } });
    expect(await failure(completeRegistration(ctx, token, lastCode("c@example.com")))).toBe(
      "auth.errors.codeExpired",
    );
  });

  it("keeps two attempts on one address apart: a stranger's password never gets in", async () => {
    const email = "victim@example.com";
    const stranger = await startRegistration(
      ctx,
      { role: "customer", data: { ...customerData(email), password: "stranger password" } },
      "en",
    );
    const own = await start(email);
    const code = lastCode(email);
    expect(await failure(completeRegistration(ctx, stranger.token, code))).toBe("auth.errors.codeInvalid");
    await completeRegistration(ctx, own.token, code);
    expect(await User.countDocuments({ email })).toBe(1);
  });

  it("never stores a password or code in readable form", async () => {
    await startRegistration(ctx, { role: "vendor", data: vendorData("d@example.com") }, "en");
    const stored = JSON.stringify([await PendingRegistration.find().lean(), await EmailLog.find().lean()]);
    expect(stored).not.toContain(PASSWORD);
    expect(stored).not.toContain(`"${lastCode("d@example.com")}"`);
  });
});

describe("an address that already has an account (SEC-05)", () => {
  it("answers like a new address, and writes to the real holder of the address instead", async () => {
    await registerCustomer(ctx, "known@example.com");
    outbox.length = 0;
    const known = await start("known@example.com");
    const fresh = await start("fresh@example.com");
    expect(Object.keys(known)).toEqual(Object.keys(fresh));
    expect(known.token).toHaveLength(fresh.token.length);
    expect(await findPendingRegistration(known.token)).toEqual({ email: "known@example.com", role: "customer" });
    for (const { token } of [known, fresh]) {
      expect(await failure(completeRegistration(ctx, token, "12345x"))).toBe("auth.errors.codeInvalid");
      expect(await failure(resendRegistrationCode(ctx, token))).toBe("no error");
    }
    const toKnown = outbox.filter((m) => m.to === "known@example.com");
    expect(toKnown).toHaveLength(1);
    expect(toKnown[0]?.subject).toBe("You already have an account");
    expect(toKnown[0]?.text).not.toMatch(/^\d{6}$/m);
    expect(await User.countDocuments({ email: "known@example.com" })).toBe(1);
  });

  it("runs out of tries at the same moment for both", async () => {
    await registerCustomer(ctx, "known@example.com");
    const tokens = [await start("known@example.com"), await start("fresh@example.com")];
    const answers = [];
    for (const { token } of tokens) {
      const seen = [];
      for (let i = 0; i < 7; i++) seen.push(await failure(completeRegistration(ctx, token, "12345x")));
      answers.push(seen);
    }
    expect(answers[0]).toEqual(answers[1]);

    // Asking for a new code opens new tries for a new address, so it must do the same for a known one.
    for (const { token } of tokens) await resendRegistrationCode(ctx, token);
    const again = [];
    for (const { token } of tokens) again.push(await failure(completeRegistration(ctx, token, "12345x")));
    expect(again).toEqual(["auth.errors.codeInvalid", "auth.errors.codeInvalid"]);
  });
});
