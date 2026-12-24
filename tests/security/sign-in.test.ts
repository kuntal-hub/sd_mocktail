import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  changePassword,
  resetPassword,
  sendResetCode,
  sendSignInCode,
  signInAfterRegistration,
  signInWithCode,
  signInWithPassword,
} from "@/lib/auth/flows";
import type { BusinessContext } from "@/lib/db/scoped";
import { AuditLog, RateLimit } from "@/modules/system/model";
import { Session, User } from "@/modules/users/model";
import { createOwner, resetOwner, setUserBlocked } from "@/modules/users/service";
import {
  clearAccounts,
  headersFor,
  lastCode,
  outbox,
  PASSWORD,
  registerCustomer,
  registerVendor,
  setupBusiness,
} from "../setup/auth";

vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);

let ctx: BusinessContext;
beforeAll(async () => {
  ctx = await setupBusiness();
});
beforeEach(clearAccounts);

const h = () => new Headers();
const failure = (p: Promise<unknown>) =>
  p.then(
    () => "no error",
    (e: { messageKey?: string }) => e.messageKey ?? String(e),
  );
const wrong = (code: string) => (code === "000000" ? "111111" : "000000");
const OWNER = { name: "Owner", email: "owner@example.com", password: "owner password 1" };
const OWNER_LOGIN = { email: OWNER.email, password: OWNER.password };
const byPassword = (email: string, password = PASSWORD) =>
  signInWithPassword(ctx, h(), "public", { email, password });

describe("sign in (CUS-02)", () => {
  it("lets a customer and a vendor in with their password and records it", async () => {
    const c = await registerCustomer(ctx);
    const v = await registerVendor(ctx);
    expect(await byPassword(c.email)).toEqual({ role: "customer", locale: "en", twoFactor: false });
    expect((await byPassword(v.email)).role).toBe("vendor");
    expect(await Session.countDocuments({ userId: c.userId })).toBe(1);
    expect(await AuditLog.countDocuments({ action: "sign_in", actorUserId: c.userId })).toBe(1);
  });

  it("signs someone in straight after they finish registering", async () => {
    const c = await registerCustomer(ctx);
    await signInAfterRegistration(ctx, h(), c.email);
    expect(await Session.countDocuments({ userId: c.userId })).toBe(1);
  });

  it("gives the same answer for a wrong password, an unknown address and the owner's address", async () => {
    const c = await registerCustomer(ctx);
    await createOwner(ctx, OWNER);
    expect(await failure(byPassword(c.email, "wrong password"))).toBe("auth.errors.invalidCredentials");
    expect(await failure(byPassword("nobody@example.com"))).toBe("auth.errors.invalidCredentials");
    expect(await failure(byPassword(OWNER.email, OWNER.password))).toBe("auth.errors.invalidCredentials");
    expect(await Session.countDocuments()).toBe(0);
  });

  it("lets only the owner through the admin door", async () => {
    const c = await registerCustomer(ctx);
    await createOwner(ctx, OWNER);
    expect(await failure(signInWithPassword(ctx, h(), "admin", { email: c.email, password: PASSWORD }))).toBe(
      "auth.errors.invalidCredentials",
    );
    expect((await signInWithPassword(ctx, h(), "admin", OWNER_LOGIN)).role).toBe("owner");
  });

  it("stops after five wrong passwords, even with the right one", async () => {
    const c = await registerCustomer(ctx);
    for (let i = 0; i < 5; i++) await failure(byPassword(c.email, "wrong password"));
    expect(await failure(byPassword(c.email))).toBe("errors.rateLimitedMinutes");
  });

  it("signs in with an emailed code, once", async () => {
    const c = await registerCustomer(ctx);
    await sendSignInCode(ctx, h(), c.email);
    const code = lastCode(c.email);
    expect((await signInWithCode(ctx, h(), { email: c.email, code })).role).toBe("customer");
    expect(await failure(signInWithCode(ctx, h(), { email: c.email, code }))).toBe("auth.errors.codeInvalid");
  });

  it("refuses a sign-in code after five wrong tries", async () => {
    const c = await registerCustomer(ctx);
    await sendSignInCode(ctx, h(), c.email);
    const code = lastCode(c.email);
    for (let i = 0; i < 5; i++) {
      expect(await failure(signInWithCode(ctx, h(), { email: c.email, code: wrong(code) }))).toBe(
        "auth.errors.codeInvalid",
      );
    }
    expect(await failure(signInWithCode(ctx, h(), { email: c.email, code }))).toMatch(/^auth\.errors\.code/);
    expect(await Session.countDocuments()).toBe(0);
  });

  it("answers wrong codes for an unknown address the same way as for a real one", async () => {
    const c = await registerCustomer(ctx);
    const answers = [];
    for (const email of [c.email, "nobody@example.com"]) {
      await sendSignInCode(ctx, h(), email);
      const code = email === c.email ? wrong(lastCode(email)) : "000000";
      const seen = [];
      for (let i = 0; i < 7; i++) seen.push(await failure(signInWithCode(ctx, h(), { email, code })));
      answers.push(seen);
    }
    expect(answers[0]).toEqual(answers[1]);
  });

  it("sends nothing and says nothing for an unknown address or the owner", async () => {
    await createOwner(ctx, OWNER);
    for (const email of ["nobody@example.com", OWNER.email]) {
      expect(await failure(sendSignInCode(ctx, h(), email))).toBe("no error");
      expect(await failure(sendResetCode(ctx, h(), email))).toBe("no error");
    }
    expect(outbox).toHaveLength(0);
  });

  it("limits how many codes can be sent", async () => {
    for (let i = 0; i < 3; i++) await sendSignInCode(ctx, h(), "nobody@example.com");
    expect(await failure(sendSignInCode(ctx, h(), "nobody@example.com"))).toBe("errors.rateLimitedMinutes");
  });
});

describe("passwords", () => {
  it("resets by email code, signs out every device and tells the person", async () => {
    const c = await registerCustomer(ctx);
    await headersFor(c.email);
    await sendResetCode(ctx, h(), c.email);
    await resetPassword(ctx, h(), { email: c.email, code: lastCode(c.email), password: "brand new pass" });
    expect(await Session.countDocuments({ userId: c.userId })).toBe(0);
    expect(outbox.at(-1)?.subject).toBe("Your password was changed");
    expect(await failure(byPassword(c.email))).toBe("auth.errors.invalidCredentials");
    expect((await byPassword(c.email, "brand new pass")).role).toBe("customer");
  });

  it("does not reset with a wrong code", async () => {
    const c = await registerCustomer(ctx);
    await sendResetCode(ctx, h(), c.email);
    const input = { email: c.email, code: wrong(lastCode(c.email)), password: "brand new pass" };
    expect(await failure(resetPassword(ctx, h(), input))).toBe("auth.errors.codeInvalid");
    await RateLimit.deleteMany({});
    expect((await byPassword(c.email)).role).toBe("customer");
  });

  it("changes a password only with the current one, and signs out other devices", async () => {
    const c = await registerCustomer(ctx);
    await headersFor(c.email);
    const mine = await headersFor(c.email);
    const change = (currentPassword: string) =>
      changePassword(ctx, mine, c.email, { currentPassword, newPassword: "brand new pass" });
    expect(await failure(change("not this one"))).toBe("errors.validation");
    expect(await Session.countDocuments({ userId: c.userId })).toBe(2);
    await change(PASSWORD);
    expect(await Session.countDocuments({ userId: c.userId })).toBe(1);
    expect((await byPassword(c.email, "brand new pass")).role).toBe("customer");
  });
});

describe("blocking (SEC-11)", () => {
  it("signs the person out at once and refuses every way back in", async () => {
    const c = await registerCustomer(ctx);
    await headersFor(c.email);
    await setUserBlocked(ctx, c.userId, { at: new Date(), reason: "test" });
    expect(await Session.countDocuments({ userId: c.userId })).toBe(0);
    expect(await failure(byPassword(c.email))).toBe("auth.errors.blocked");
    await sendSignInCode(ctx, h(), c.email);
    expect(await failure(signInWithCode(ctx, h(), { email: c.email, code: lastCode(c.email) }))).toBe(
      "auth.errors.blocked",
    );
    expect(await Session.countDocuments()).toBe(0);
    await setUserBlocked(ctx, c.userId, null);
    expect((await byPassword(c.email)).role).toBe("customer");
  });
});

describe("the owner (SEC-10, ACC-01)", () => {
  it("refuses a second owner, also when two scripts run together", async () => {
    const results = await Promise.allSettled([
      createOwner(ctx, OWNER),
      createOwner(ctx, { ...OWNER, email: "second@example.com" }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    await expect(createOwner(ctx, { ...OWNER, email: "third@example.com" })).rejects.toThrow("already exists");
    expect(await User.countDocuments({ role: "owner" })).toBe(1);
  });

  it("is refused by the database even if the check is skipped", async () => {
    await createOwner(ctx, OWNER);
    await expect(
      User.create([{ name: "X", email: "x@example.com", role: "owner", businessId: ctx.businessId }]),
    ).rejects.toMatchObject({ code: 11000 });
  });

  it("recovers access with owner:reset and signs out everywhere", async () => {
    const id = await createOwner(ctx, OWNER);
    await headersFor(OWNER.email, OWNER.password);
    expect(await resetOwner(ctx, "recovered pass 9")).toEqual({ email: OWNER.email });
    expect(await Session.countDocuments({ userId: id })).toBe(0);
    const again = { email: OWNER.email, password: "recovered pass 9" };
    expect((await signInWithPassword(ctx, h(), "admin", again)).role).toBe("owner");
  });
});
