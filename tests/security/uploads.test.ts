import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Types } from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as openFile } from "@/app/api/files/[assetId]/route";
import { MAX_VENDOR_DOCUMENTS } from "@/core/media";
import type { BusinessContext } from "@/lib/db/scoped";
import type { StorageProvider } from "@/lib/storage";
import { startUploadAction } from "@/modules/media/actions";
import { MediaAsset } from "@/modules/media/model";
import { startUpload } from "@/modules/media/service";
import { createOwner } from "@/modules/users/service";
import { Vendor } from "@/modules/vendors/model";
import { listVendorDocuments } from "@/modules/vendors/queries";
import { addVendorDocument, removeVendorDocument } from "@/modules/vendors/service";
import { clearAccounts, headersFor, registerCustomer, registerVendor, setupBusiness, setVendorStatus } from "../setup/auth";

/** SEC-07, VEN-02: what may be uploaded, and who may open it. */
const state = vi.hoisted(() => ({ headers: new Headers(), storage: null as unknown }));
vi.mock("next/headers", () => ({ headers: async () => state.headers, cookies: async () => ({ set: () => {}, toString: () => state.headers.get("cookie") ?? "" }) }));
vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);
vi.mock("@/lib/storage", async (original) => ({
  ...(await original<object>()),
  getStorage: () => state.storage,
}));

const PDF = new TextEncoder().encode("%PDF-1.7 licence");
const HTML = new TextEncoder().encode("<script>alert(1)</script>");
const OWNER = { name: "Owner", email: "owner@example.com", password: "owner password 1" };

let ctx: BusinessContext;
let root: string;
let storage: StorageProvider;

beforeAll(async () => {
  ctx = await setupBusiness();
  await MediaAsset.init();
  root = await mkdtemp(path.join(tmpdir(), "sd-uploads-"));
  const { createLocalProvider } = await import("@/lib/storage/local");
  storage = createLocalProvider({ root, secret: "s" });
  state.storage = storage;
});
afterAll(async () => rm(root, { recursive: true, force: true }));
beforeEach(async () => {
  await clearAccounts();
  await MediaAsset.collection.deleteMany({});
  state.headers = new Headers();
});

async function approvedVendor() {
  const account = await registerVendor(ctx);
  await setVendorStatus(account.userId, "approved");
  const row = (await Vendor.findOne({ userId: account.userId }).lean())!;
  return { ...ctx, userId: account.userId, vendorId: row._id, email: account.email };
}
type Self = Awaited<ReturnType<typeof approvedVendor>>;

/** What the browser does: ask, then put the bytes into storage. */
async function upload(self: Self, body: Uint8Array, type = "application/pdf") {
  const owner = { ...self, ownerKind: "vendor" as const, ownerId: self.vendorId };
  const { assetId } = await startUpload(owner, { purpose: "vendor_document", name: "licence.pdf", type, size: body.length });
  const asset = (await MediaAsset.findById(assetId).lean())!;
  await storage.put(body, { key: asset.key, contentType: type, visibility: "private" });
  return new Types.ObjectId(assetId);
}

const open = (id: string) => openFile(new Request("http://x"), { params: Promise.resolve({ assetId: id }) });

describe("what may be uploaded", () => {
  it("accepts a real PDF and lists it", async () => {
    const self = await approvedVendor();
    const id = await upload(self, PDF);
    await addVendorDocument(self, "tradeLicence", id);
    expect(await listVendorDocuments(ctx, self.vendorId)).toMatchObject([{ kind: "tradeLicence", name: "licence.pdf" }]);
  });

  it("deletes a file that is not what it claimed to be", async () => {
    const self = await approvedVendor();
    const id = await upload(self, HTML);
    const { key } = (await MediaAsset.findById(id).lean())!;
    await expect(addVendorDocument(self, "other", id)).rejects.toMatchObject({ messageKey: "validation.fileType" });
    expect(await storage.inspect(key, "private")).toBeNull();
    expect(await MediaAsset.countDocuments({})).toBe(0);
    expect(await listVendorDocuments(ctx, self.vendorId)).toEqual([]);
  });

  it("refuses types and sizes before signing anything", async () => {
    const self = await approvedVendor();
    state.headers = await headersFor(self.email);
    const ask = (over: object) =>
      startUploadAction({ purpose: "vendor_document", name: "a", type: "application/pdf", size: 10, ...over });
    expect(await ask({ type: "image/svg+xml" })).toMatchObject({ error: { messageKey: "validation.fileType" } });
    expect(await ask({ size: 10_000_001 })).toMatchObject({ error: { messageKey: "validation.fileSize" } });
    expect(await ask({ purpose: "logo", type: "image/png" })).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    expect(await MediaAsset.countDocuments({})).toBe(0);
    expect(await ask({})).toMatchObject({ ok: true });
  });

  it("does not let a vendor who is not approved, or a customer, upload", async () => {
    const ask = () => startUploadAction({ purpose: "vendor_document", name: "a", type: "application/pdf", size: 10 });
    expect(await ask()).toMatchObject({ error: { code: "UNAUTHENTICATED" } });
    state.headers = await headersFor((await registerVendor(ctx)).email);
    expect(await ask()).toMatchObject({ error: { code: "NOT_FOUND" } });
    state.headers = await headersFor((await registerCustomer(ctx)).email);
    expect(await ask()).toMatchObject({ error: { code: "NOT_FOUND" } });
  });

  it("cannot attach or remove another vendor's file", async () => {
    const a = await approvedVendor();
    const b = await approvedVendor();
    const id = await upload(a, PDF);
    await expect(addVendorDocument(b, "other", id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await addVendorDocument(a, "other", id);
    await expect(removeVendorDocument(b, id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await removeVendorDocument(a, id);
    expect(await MediaAsset.countDocuments({})).toBe(0);
  });

  it("stops at the limit and leaves no stray file", async () => {
    const self = await approvedVendor();
    const document = { mediaAssetId: new Types.ObjectId(), kind: "other", uploadedAt: new Date() };
    await Vendor.collection.updateOne(
      { _id: self.vendorId },
      { $set: { documents: Array.from({ length: MAX_VENDOR_DOCUMENTS }, () => document) } },
    );
    await expect(addVendorDocument(self, "other", await upload(self, PDF))).rejects.toMatchObject({
      messageKey: "vendor.documents.full",
    });
    expect(await MediaAsset.countDocuments({})).toBe(0);
  });
});

describe("who may open a private file", () => {
  it("only its vendor and the owner, through a link that expires", async () => {
    await createOwner(ctx, OWNER);
    const self = await approvedVendor();
    const other = await approvedVendor();
    const customer = await registerCustomer(ctx);
    const asset = await upload(self, PDF);
    await addVendorDocument(self, "identity", asset);
    const id = asset.toHexString();

    expect((await open(id)).status).toBe(401);
    for (const email of [other.email, customer.email]) {
      state.headers = await headersFor(email);
      expect((await open(id)).status, email).toBe(404);
    }
    for (const [email, password] of [[self.email], [OWNER.email, OWNER.password]] as [string, string?][]) {
      state.headers = await headersFor(email, password);
      const res = await open(id);
      expect(res.status, email).toBe(302);
      expect(res.headers.get("location")).toMatch(/\?exp=\d+&sig=/);
      expect(res.headers.get("cache-control")).toContain("no-store");
    }
    expect((await open(new Types.ObjectId().toHexString())).status).toBe(404);
    expect((await open("not-an-id")).status).toBe(404);

    await setVendorStatus(self.userId, "suspended");
    state.headers = await headersFor(self.email);
    expect((await open(id)).status).toBe(404);
  });

  it("not before the server has checked it", async () => {
    const self = await approvedVendor();
    state.headers = await headersFor(self.email);
    expect((await open((await upload(self, HTML)).toHexString())).status).toBe(404);
  });
});
