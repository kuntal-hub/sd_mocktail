import { Types } from "mongoose";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Result } from "@/core/result";
import type { BusinessContext } from "@/lib/db/scoped";
import { listAudit } from "@/modules/system/queries";
import { AuditLog } from "@/modules/system/model";
import { recordAudit } from "@/modules/system/service";
import {
  changePasswordAction,
  confirmTwoFactorAction,
  endSessionAction,
  newRecoveryCodesAction,
  ownerSignInAction,
  ownerTwoFactorAction,
  startTwoFactorAction,
  stopTwoFactorAction,
} from "@/modules/users/actions";
import { Session, User } from "@/modules/users/model";
import { listSessions } from "@/modules/users/queries";
import { createOwner } from "@/modules/users/service";
import { clearAccounts, headersFor, registerCustomer, registerVendor, setupBusiness } from "../setup/auth";
import { appCode } from "../setup/totp";

/**
 * Two-step sign-in, devices and the audit log (ADM-04, IMP-13), through the real actions. The jar
 * plays the browser: cookies set by an action are sent with the next one.
 */
const browser = vi.hoisted(() => ({ jar: new Map<string, string>() }));
vi.mock("next/headers", () => {
  const cookie = () => [...browser.jar].map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("; ");
  return {
    headers: async () => new Headers({ cookie: cookie() }),
    cookies: async () => ({
      get: (name: string) => (browser.jar.has(name) ? { name, value: browser.jar.get(name) } : undefined),
      set: (name: string, value: string, options?: { maxAge?: number }) => {
        if (!value || options?.maxAge === 0) browser.jar.delete(name);
        else browser.jar.set(name, value);
      },
      delete: (name: string) => browser.jar.delete(name),
      toString: cookie,
    }),
  };
});
vi.mock("next/cache", () => ({ refresh: () => {}, updateTag: () => {} }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirect:${to}`);
  },
}));
vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);

const OWNER = { name: "Owner", email: "owner@example.com", password: "owner password 1" };
const PASSWORD = { currentPassword: OWNER.password };
let ctx: BusinessContext;
let ownerId: Types.ObjectId;

beforeAll(async () => {
  ctx = await setupBusiness();
});
beforeEach(async () => {
  browser.jar.clear();
  await clearAccounts();
  await AuditLog.collection.deleteMany({});
  await createOwner(ctx, OWNER);
  ownerId = (await User.findOne({ role: "owner" }).lean())!._id;
});

const landing = (p: Promise<unknown>) =>
  p.then(
    (r) => ((r as Result<unknown>).ok ? "no redirect" : (r as { error: { messageKey?: string } }).error.messageKey),
    (e: Error) => e.message.replace("redirect:", ""),
  );
const signIn = () => landing(ownerSignInAction({ email: OWNER.email, password: OWNER.password }, undefined));
function data<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.data;
}
const refusal = (r: Result<unknown>) => (r.ok ? "ok" : (r.error.fieldErrors ?? r.error.code));
const becomePerson = async (email: string) => {
  browser.jar.clear();
  for (const part of (await headersFor(email)).get("cookie")!.split("; ")) {
    const at = part.indexOf("=");
    browser.jar.set(part.slice(0, at), decodeURIComponent(part.slice(at + 1)));
  }
};

async function switchOn() {
  expect(await signIn()).toBe("/admin");
  const setup = data(await startTwoFactorAction(PASSWORD));
  const codes = data(await confirmTwoFactorAction({ code: appCode(setup.secret) }));
  return { secret: setup.secret, codes };
}

describe("two-step sign-in (IMP-13)", () => {
  it("is on only after a right code from the app", async () => {
    expect(await signIn()).toBe("/admin");
    const { secret, qr } = data(await startTwoFactorAction(PASSWORD));
    expect(qr.path).toMatch(/^M/);
    const right = appCode(secret);
    const wrong = right === "000000" ? "111111" : "000000";
    expect(refusal(await confirmTwoFactorAction({ code: wrong }))).toEqual({ code: "auth.errors.codeInvalid" });
    expect((await User.findById(ownerId).lean())!.twoFactorEnabled).toBe(false);
    expect(data(await confirmTwoFactorAction({ code: right }))).toHaveLength(10);
    expect((await User.findById(ownerId).lean())!.twoFactorEnabled).toBe(true);
  });

  it("then asks for a code: the password alone opens nothing", async () => {
    const { secret } = await switchOn();
    browser.jar.clear();
    await Session.deleteMany({});
    expect(await signIn()).toBe("/admin/two-factor");
    expect(await Session.countDocuments({}), "no session yet").toBe(0);
    expect(refusal(await startTwoFactorAction(PASSWORD))).toBe("UNAUTHENTICATED");
    expect(await landing(ownerTwoFactorAction({ code: appCode(secret), recovery: false }))).toBe("/admin");
    expect(await Session.countDocuments({ userId: ownerId })).toBe(1);
  });

  it("stops after five wrong codes, even with the right one", async () => {
    const { secret } = await switchOn();
    browser.jar.clear();
    await signIn();
    const right = appCode(secret);
    const wrong = right === "000000" ? "111111" : "000000";
    for (let i = 0; i < 5; i += 1) await ownerTwoFactorAction({ code: wrong, recovery: false });
    expect(await landing(ownerTwoFactorAction({ code: right, recovery: false }))).not.toBe("/admin");
  });

  it("accepts each recovery code once, and new codes replace the old ones", async () => {
    const { codes } = await switchOn();
    const enter = async (code: string) => {
      browser.jar.clear();
      await signIn();
      return landing(ownerTwoFactorAction({ code, recovery: true }));
    };
    expect(await enter(codes[0]!)).toBe("/admin");
    expect(await enter(codes[0]!)).toBe("auth.errors.codeInvalid");
    expect(await enter(codes[1]!)).toBe("/admin");
    const fresh = data(await newRecoveryCodesAction(PASSWORD));
    expect(await enter(codes[2]!)).toBe("auth.errors.codeInvalid");
    expect(await enter(fresh[0]!)).toBe("/admin");
  });

  it("needs the password for every change, and can be switched off", async () => {
    await switchOn();
    const wrong = { currentPassword: "not my password" };
    const refused = { currentPassword: "auth.errors.currentPasswordWrong" };
    expect(refusal(await newRecoveryCodesAction(wrong))).toEqual(refused);
    expect(refusal(await stopTwoFactorAction(wrong))).toEqual(refused);
    data(await stopTwoFactorAction(PASSWORD));
    browser.jar.clear();
    expect(await signIn()).toBe("/admin");
  });

  it("writes every step to the sign-in history, without any secret", async () => {
    const { secret, codes } = await switchOn();
    browser.jar.clear();
    await signIn();
    await landing(ownerTwoFactorAction({ code: codes[0]!, recovery: true }));
    const rows = await AuditLog.find({ category: "auth" }).lean();
    expect(rows.map((r) => r.action)).toEqual(
      expect.arrayContaining(["two_factor.on", "sign_in.second_step", "sign_in.recovery_code"]),
    );
    const text = JSON.stringify(rows);
    for (const value of [secret, ...codes, OWNER.password]) expect(text).not.toContain(value);
  });
});

describe("the owner's password", () => {
  it("must have 12 characters, as in the terminal", async () => {
    await signIn();
    expect(refusal(await changePasswordAction({ ...PASSWORD, newPassword: "eleven char" }))).toEqual({
      newPassword: "validation.ownerPasswordShort",
    });
    data(await changePasswordAction({ ...PASSWORD, newPassword: "twelve chars" }));
  });
});

describe("signed-in devices", () => {
  it("lists the owner's own devices and ends one of them", async () => {
    const customer = await registerCustomer(ctx);
    await headersFor(customer.email);
    await headersFor(OWNER.email, OWNER.password);
    await signIn();
    const current = (await Session.find({ userId: ownerId }).sort({ _id: -1 }).lean())[0]!._id.toHexString();
    const devices = await listSessions(ownerId, current);
    expect(devices.map((d) => d.current).sort()).toEqual([false, true]);
    const other = devices.find((d) => !d.current)!;
    data(await endSessionAction(other.id));
    expect((await listSessions(ownerId, current)).map((d) => d.id)).toEqual([current]);
    // Not this device, not a customer's, not a made-up one.
    const theirs = (await Session.findOne({ userId: customer.userId }).lean())!._id.toHexString();
    for (const id of [current, theirs, new Types.ObjectId().toHexString()]) {
      expect(refusal(await endSessionAction(id))).toBe("NOT_FOUND");
    }
    expect(refusal(await endSessionAction({ $ne: null }))).not.toBe("ok");
    expect(await Session.countDocuments({})).toBe(2);
  });
});

describe("who may use it (SEC-01)", () => {
  it("nobody but the owner", async () => {
    const every = () =>
      Promise.all([
        startTwoFactorAction(PASSWORD),
        confirmTwoFactorAction({ code: "123456" }),
        newRecoveryCodesAction(PASSWORD),
        stopTwoFactorAction(PASSWORD),
        endSessionAction(new Types.ObjectId().toHexString()),
      ]);
    expect(new Set((await every()).map(refusal))).toEqual(new Set(["UNAUTHENTICATED"]));
    for (const person of [await registerCustomer(ctx), await registerVendor(ctx)]) {
      await becomePerson(person.email);
      expect(new Set((await every()).map(refusal))).toEqual(new Set(["NOT_FOUND"]));
    }
  });
});

describe("audit log viewer (SEC-09)", () => {
  it("separates sign-ins from changes, newest first, with names", async () => {
    const entry = { actorUserId: ownerId, actorRole: "owner" as const, entity: "business" };
    await signIn();
    await recordAudit(ctx, { ...entry, category: "settings", action: "first", before: { a: 1 }, after: { a: 2 } });
    await recordAudit(ctx, { ...entry, category: "block", action: "second" });
    const other = { businessId: new Types.ObjectId() };
    await recordAudit(other, { ...entry, category: "settings", action: "another business" });

    const signIns = await listAudit(ctx, { view: "sign-ins", page: 1 });
    expect(signIns.items.map((i) => [i.action, i.who])).toContainEqual(["sign_in", "Owner"]);
    expect(signIns.items.every((i) => !["first", "second"].includes(i.action))).toBe(true);
    const all = await listAudit(ctx, { view: "all", page: 1 });
    expect(all.items.map((i) => i.action)).toEqual(["second", "first"]);
    expect(all.items[1]!.changes).toEqual([{ field: "A", from: "1", to: "2" }]);
    expect((await listAudit(ctx, { view: "settings", page: 1 })).items.map((i) => i.action)).toEqual(["first"]);
    expect(await listAudit(ctx, { view: "all", page: 9 })).toMatchObject({ items: [], totalPages: 1 });
  });
});
