import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { BusinessContext } from "@/lib/db/scoped";
import { GET as pollNotifications } from "@/app/api/poll/notifications/route";
import { requireCustomer, requireOwner, requireUser, requireVendor } from "@/lib/auth/guards";
import { User } from "@/modules/users/model";
import { createOwner } from "@/modules/users/service";
import {
  clearAccounts,
  headersFor,
  registerCustomer,
  registerVendor,
  setupBusiness,
  setVendorStatus,
} from "../setup/auth";

/** SEC-01, SEC-02: every role against every guard. */
const request = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({ headers: async () => request.headers, cookies: async () => ({ set: () => {}, toString: () => request.headers.get("cookie") ?? "" }) }));
vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);

let ctx: BusinessContext;
beforeAll(async () => {
  ctx = await setupBusiness();
});
beforeEach(async () => {
  await clearAccounts();
  request.headers = new Headers();
});

const outcome = (p: Promise<{ role: string }>) =>
  p.then(
    (a) => a.role,
    (e: { code?: string }) => e.code ?? String(e),
  );
const OWNER = { name: "Owner", email: "owner@example.com", password: "owner password 1" };

async function everyGuard() {
  return {
    owner: await outcome(requireOwner()),
    customer: await outcome(requireCustomer()),
    vendor: await outcome(requireVendor()),
    anyVendor: await outcome(requireVendor({ anyStatus: true })),
  };
}

describe("who may pass which guard", () => {
  it("nobody without a session", async () => {
    expect(await everyGuard()).toEqual({
      owner: "UNAUTHENTICATED",
      customer: "UNAUTHENTICATED",
      vendor: "UNAUTHENTICATED",
      anyVendor: "UNAUTHENTICATED",
    });
  });

  it("nobody with a made-up or altered cookie", async () => {
    const c = await registerCustomer(ctx);
    const real = (await headersFor(c.email)).get("cookie")!;
    request.headers = new Headers({ cookie: real });
    expect(await outcome(requireUser())).toBe("customer");
    for (const cookie of ["sd.session_token=abc.def", real.replace("=", "=x")]) {
      request.headers = new Headers({ cookie });
      expect(await outcome(requireUser())).toBe("UNAUTHENTICATED");
    }
  });

  it("a customer: only customer pages", async () => {
    request.headers = await headersFor((await registerCustomer(ctx)).email);
    expect(await everyGuard()).toEqual({
      owner: "NOT_FOUND",
      customer: "customer",
      vendor: "NOT_FOUND",
      anyVendor: "NOT_FOUND",
    });
  });

  it.each(["pending", "rejected", "suspended"])("a %s vendor: only the status screens", async (status) => {
    const v = await registerVendor(ctx);
    await setVendorStatus(v.userId, status);
    request.headers = await headersFor(v.email);
    expect(await everyGuard()).toEqual({
      owner: "NOT_FOUND",
      customer: "NOT_FOUND",
      vendor: "NOT_FOUND",
      anyVendor: "vendor",
    });
  });

  it("an approved vendor: the vendor panel", async () => {
    const v = await registerVendor(ctx);
    await setVendorStatus(v.userId, "approved");
    request.headers = await headersFor(v.email);
    expect(await everyGuard()).toEqual({
      owner: "NOT_FOUND",
      customer: "NOT_FOUND",
      vendor: "vendor",
      anyVendor: "vendor",
    });
  });

  it("the owner: only the owner panel", async () => {
    await createOwner(ctx, OWNER);
    request.headers = await headersFor(OWNER.email, OWNER.password);
    expect(await everyGuard()).toEqual({
      owner: "owner",
      customer: "NOT_FOUND",
      vendor: "NOT_FOUND",
      anyVendor: "NOT_FOUND",
    });
  });

  it("stops a blocked person even if a session were left behind", async () => {
    const c = await registerCustomer(ctx);
    request.headers = await headersFor(c.email);
    await User.collection.updateOne({ _id: c.userId }, { $set: { blockedAt: new Date() } });
    expect(await outcome(requireCustomer())).toBe("UNAUTHENTICATED");
  });

  it("tells the bell only how many of the person's own notifications are unread", async () => {
    expect((await pollNotifications()).status).toBe(401);
    await createOwner(ctx, OWNER);
    const c = await registerCustomer(ctx);
    request.headers = await headersFor(OWNER.email, OWNER.password);
    expect(await (await pollNotifications()).json()).toEqual({ unread: 1 });
    request.headers = await headersFor(c.email);
    expect(await (await pollNotifications()).json()).toEqual({ unread: 0 });
  });

  it("gives each person their own profile, never another's", async () => {
    const a = await registerCustomer(ctx);
    const b = await registerCustomer(ctx);
    request.headers = await headersFor(a.email);
    const actorA = await requireCustomer();
    request.headers = await headersFor(b.email);
    const actorB = await requireCustomer();
    expect(actorA.userId.toHexString()).toBe(a.userId.toHexString());
    expect(actorA.customerId.toHexString()).not.toBe(actorB.customerId.toHexString());
  });
});
