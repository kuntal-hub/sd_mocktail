import { Types } from "mongoose";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { BusinessContext } from "@/lib/db/scoped";
import { recordOpenedAction, revokeShareAction } from "@/modules/shares/actions";
import { ShareLink } from "@/modules/shares/model";
import { findShare, listShareLinks } from "@/modules/shares/queries";
import { createShareLink, forgetShareLinks, recordShareOpened } from "@/modules/shares/service";
import { clearAccounts, headersFor, registerCustomer, setupBusiness } from "../setup/auth";

/** MB-07, SEC-02, D-048: private links that cannot be read from the database, end, and can be stopped. */
const state = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({
  headers: async () => state.headers,
  cookies: async () => ({ set: () => {}, toString: () => state.headers.get("cookie") ?? "" }),
}));
vi.mock("next/cache", () => ({ refresh: () => {} }));
vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);

const CHROME = "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36";
let ctx: BusinessContext;
beforeAll(async () => {
  ctx = await setupBusiness();
  await ShareLink.init();
});
beforeEach(async () => {
  await clearAccounts();
  await ShareLink.collection.deleteMany({});
  state.headers = new Headers();
});

const visit = (extra: Record<string, string> = {}) => {
  state.headers = new Headers({ "user-agent": CHROME, "x-forwarded-for": "203.0.113.7", ...extra });
};
async function link(days: 7 | 30 | 90 = 7) {
  const sharer = { ...ctx, userId: new Types.ObjectId() };
  const resourceId = new Types.ObjectId();
  const { token } = await createShareLink(sharer, { kind: "design", resourceId, days });
  return { sharer, resourceId, token, row: (await ShareLink.findOne({ resourceId }).lean())! };
}
const change = (id: Types.ObjectId, set: object) => ShareLink.collection.updateOne({ _id: id }, { $set: set });

describe("a private link", () => {
  it("keeps only a hash of its address", async () => {
    const { token, row } = await link();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(JSON.stringify(row)).not.toContain(token);
    expect((await listShareLinks(ctx, "design", row.resourceId))[0]).toEqual({
      id: row._id.toHexString(),
      state: "active",
      createdAt: row.createdAt.toISOString(),
      expiresAt: row.expiresAt.toISOString(),
      openCount: 0,
      lastOpenedAt: null,
    });
  });

  it("gives the same answer for a wrong, expired and stopped address, and for another business", async () => {
    const { token, resourceId, row } = await link();
    expect(await findShare(ctx, token)).toEqual({ kind: "design", resourceId });
    const wrong = `${token.slice(0, -1)}${token.endsWith("A") ? "B" : "A"}`;
    for (const address of [wrong, "", "x", token.slice(1), `${token}A`, null, { $ne: "" }, undefined]) {
      expect(await findShare(ctx, address)).toBeNull();
    }
    expect(await findShare({ businessId: new Types.ObjectId() }, token)).toBeNull();
    await change(row._id, { expiresAt: new Date(Date.now() - 1) });
    expect(await findShare(ctx, token)).toBeNull();
    await change(row._id, { expiresAt: new Date(Date.now() + 60_000), revokedAt: new Date() });
    expect(await findShare(ctx, token)).toBeNull();
  });

  it("is stopped only by the person who made it", async () => {
    const { email, userId } = await registerCustomer(ctx);
    const resourceId = new Types.ObjectId();
    const mine = await createShareLink({ ...ctx, userId }, { kind: "design", resourceId, days: 7 });
    const id = (await ShareLink.findOne({ resourceId }).lean())!._id.toHexString();
    expect(await revokeShareAction(id)).toMatchObject({ ok: false, error: { code: "UNAUTHENTICATED" } });
    state.headers = await headersFor((await registerCustomer(ctx)).email);
    expect(await revokeShareAction(id)).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    expect(await findShare(ctx, mine.token)).not.toBeNull();
    state.headers = await headersFor(email);
    expect(await revokeShareAction(id)).toMatchObject({ ok: true });
    expect(await findShare(ctx, mine.token)).toBeNull();
    expect(await revokeShareAction(id), "a second time there is nothing to stop").toMatchObject({ ok: false });
  });

  it("allows ten working links for one thing; stopped and expired ones do not count", async () => {
    const { sharer, resourceId, row } = await link();
    const again = () => createShareLink(sharer, { kind: "design", resourceId, days: 30 });
    for (let i = 0; i < 9; i += 1) await again();
    await expect(again()).rejects.toMatchObject({ code: "QUOTA_EXCEEDED" });
    await change(row._id, { revokedAt: new Date() });
    await expect(again()).resolves.toBeTruthy();
  });

  it("goes when the thing itself goes", async () => {
    const { resourceId, token } = await link();
    const other = await link();
    await forgetShareLinks(ctx, "design", [resourceId]);
    expect(await findShare(ctx, token)).toBeNull();
    expect(await findShare(ctx, other.token)).not.toBeNull();
  });
});

describe("opened", () => {
  const count = async (id: Types.ObjectId) => (await ShareLink.findById(id).lean())!.openCount;

  it("counts a real visit, and looking a link up never does", async () => {
    const { token, row } = await link();
    await findShare(ctx, token);
    expect(await count(row._id)).toBe(0);
    visit();
    expect(await recordOpenedAction(token)).toBeNull();
    expect(await count(row._id)).toBe(1);
    expect((await listShareLinks(ctx, "design", row.resourceId))[0]!.lastOpenedAt).not.toBeNull();
  });

  it("does not count previews, pages loaded ahead of time, or its own maker", async () => {
    const { token, row, sharer } = await link();
    visit({ "user-agent": "WhatsApp/2.24.1 A" });
    await recordOpenedAction(token);
    visit({ "sec-purpose": "prefetch;prerender" });
    await recordOpenedAction(token);
    await recordShareOpened(ctx, token, sharer.userId);
    expect(await count(row._id)).toBe(0);
  });

  it("does not count, and does not tell, once the link has ended", async () => {
    const { token, row } = await link();
    await change(row._id, { revokedAt: new Date() });
    visit();
    expect(await recordOpenedAction(token)).toBeNull();
    expect(await recordOpenedAction("wrong")).toBeNull();
    expect(await recordOpenedAction({ $gt: "" })).toBeNull();
    expect(await count(row._id)).toBe(0);
  });

  it("stops counting when one address asks far too often", async () => {
    const { token, row } = await link();
    visit();
    for (let i = 0; i < 65; i += 1) await recordOpenedAction(token);
    expect(await count(row._id)).toBe(60);
  });
});
