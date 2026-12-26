import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Types } from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as openPhoto } from "@/app/api/photos/[assetId]/route";
import { addDays, toLocalDate } from "@/core/dates";
import type { MediaPurpose } from "@/core/media";
import type { BusinessContext } from "@/lib/db/scoped";
import type { StorageProvider } from "@/lib/storage";
import { MediaAsset } from "@/modules/media/model";
import { startUpload } from "@/modules/media/service";
import { createOwner } from "@/modules/users/service";
import * as vendorActions from "@/modules/vendors/actions";
import { Vendor, VendorAvailability, VendorPortfolioItem, VendorRateCard } from "@/modules/vendors/model";
import {
  getServiceRequest,
  getVendorFigures,
  getVendorProfile,
  listMarkedDays,
  listPortfolio,
  listVendorRates,
} from "@/modules/vendors/queries";
import { clearAccounts, headersFor, registerCustomer, registerVendor, setupBusiness, setVendorStatus } from "../setup/auth";
import { forbiddenIn } from "../setup/forbidden";

/** SEC-01 to SEC-03, VEN-04 to VEN-06: a vendor's rates, days and photos are theirs and the owner's. */
const state = vi.hoisted(() => ({ headers: new Headers(), storage: null as unknown }));
vi.mock("next/headers", () => ({
  headers: async () => state.headers,
  cookies: async () => ({ set: () => {}, toString: () => state.headers.get("cookie") ?? "" }),
}));
vi.mock("next/cache", () => ({ refresh: () => {}, updateTag: () => {}, revalidateTag: () => {} }));
vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);
vi.mock("@/lib/storage", async (original) => ({ ...(await original<object>()), getStorage: () => state.storage }));

const OWNER = { name: "Owner", email: "owner@example.com", password: "owner password 1" };
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
const MODELS = [VendorRateCard, VendorAvailability, VendorPortfolioItem, MediaAsset];
const id = new Types.ObjectId().toHexString();
const today = toLocalDate();
const RATE = {
  supersedesId: "", serviceKey: "flower-decoration", title: "Stage", unit: "FIXED", ratePaise: 12_345_00, notes: "",
};

/** Valid input for every action, so a refusal is about who asks and not about what was sent. */
const VENDOR_INPUT: Record<string, unknown[]> = {
  updateVendorDetailsAction: [{ contactPerson: "A", phone: "9830012345", areaNotes: "Kolkata", locale: "en", version: 0 }],
  addDocumentAction: [{ kind: "other", assetId: id }],
  removeDocumentAction: [id],
  updateAreasAction: [{ areaNotes: "Howrah", version: 0 }],
  submitRateAction: [RATE],
  withdrawRateAction: [id],
  requestServicesAction: [{ serviceKeys: ["lighting"] }],
  withdrawServicesAction: [],
  addPhotoAction: [{ assetId: id, serviceKey: "flower-decoration", captionEn: "", captionBn: "" }],
  removePhotoAction: [id],
  setAvailabilityAction: [{ from: today, to: today, state: "busy" }],
};
const OWNER_INPUT: Record<string, unknown[]> = {
  saveVendorAction: [
    {
      id: "", businessName: "X", contactPerson: "X", phone: "9830012345", email: "", serviceKeys: ["lighting"],
      areaNotes: "", ownerNotes: "", version: 0,
    },
  ],
  savePublicProfileAction: [{ id, published: true, name: "X", summaryEn: "", summaryBn: "", prices: [], version: 0 }],
  featureVendorAction: [{ id, featured: true }],
  moveFeaturedAction: [{ id, direction: "up" }],
  decideVendorAction: [{ id, from: "pending", to: "approved", reason: "" }],
  decideRateAction: [{ id, to: "approved", reason: "" }],
  decideServicesAction: [{ vendorId: id, requestedAt: new Date().toISOString(), to: "approved", reason: "" }],
  decidePhotoAction: [{ id, from: "pending", to: "approved", reason: "" }],
};
type Action = (...input: unknown[]) => Promise<{ ok: boolean; data?: unknown; error?: { code: string } }>;
const actions = vendorActions as unknown as Record<string, Action>;
const run = (name: string, ...input: unknown[]) => actions[name]!(...input);

let ctx: BusinessContext;
let root: string;
let storage: StorageProvider;
beforeAll(async () => {
  ctx = await setupBusiness();
  await Promise.all(MODELS.map((m) => m.init()));
  root = await mkdtemp(path.join(tmpdir(), "sd-photos-"));
  const { createLocalProvider } = await import("@/lib/storage/local");
  storage = createLocalProvider({ root, secret: "s" });
  state.storage = storage;
});
afterAll(async () => rm(root, { recursive: true, force: true }));
beforeEach(async () => {
  await clearAccounts();
  for (const m of MODELS) await m.collection.deleteMany({});
  state.headers = new Headers();
});

async function approvedVendor() {
  const account = await registerVendor(ctx);
  await setVendorStatus(account.userId, "approved");
  const row = (await Vendor.findOne({ userId: account.userId }).lean())!;
  return { ...ctx, userId: account.userId, vendorId: row._id, email: account.email };
}
type Self = Awaited<ReturnType<typeof approvedVendor>>;
const as = async (email: string, password?: string) => {
  state.headers = await headersFor(email, password);
};
const asOwner = async () => {
  await createOwner(ctx, OWNER);
  await as(OWNER.email, OWNER.password);
};

/** What the browser does: ask, then put the bytes into storage. */
async function upload(self: Self, purpose: MediaPurpose = "vendor_portfolio") {
  const { assetId } = await startUpload(
    { ...self, ownerKind: "vendor", ownerId: self.vendorId },
    { purpose, name: "stage.jpg", type: "image/jpeg", size: JPEG.length },
  );
  const asset = (await MediaAsset.findById(assetId).lean())!;
  await storage.put(JPEG, { key: asset.key, contentType: "image/jpeg", visibility: "private" });
  return assetId;
}
async function sendPhoto(self: Self) {
  await as(self.email);
  const assetId = await upload(self);
  expect(await run("addPhotoAction", { assetId, serviceKey: "flower-decoration", captionEn: "Stage", captionBn: "" })).toMatchObject({ ok: true });
  return { assetId, photo: (await listPortfolio(ctx, self.vendorId))[0]! };
}
const open = async (assetId: string) => {
  const response = await openPhoto(new Request("http://x"), { params: Promise.resolve({ assetId }) });
  return { status: response.status, bytes: (await response.arrayBuffer()).byteLength, cache: response.headers.get("cache-control") };
};

describe("actions", () => {
  it("are all covered here", () => {
    expect(Object.keys(actions).sort()).toEqual([...Object.keys(VENDOR_INPUT), ...Object.keys(OWNER_INPUT)].sort());
  });

  it.each(["a visitor", "a customer", "a waiting vendor", "a suspended vendor", "an approved vendor", "the owner"])(
    "%s gets only what is theirs",
    async (who) => {
      let code = "NOT_FOUND";
      if (who === "a visitor") code = "UNAUTHENTICATED";
      else if (who === "a customer") await as((await registerCustomer(ctx)).email);
      else if (who === "the owner") await asOwner();
      else {
        const account = await registerVendor(ctx);
        if (who !== "a waiting vendor") {
          await setVendorStatus(account.userId, who === "an approved vendor" ? "approved" : "suspended");
        }
        await as(account.email);
      }
      const refused = {
        ...(who === "an approved vendor" ? {} : VENDOR_INPUT),
        ...(who === "the owner" ? {} : OWNER_INPUT),
      };
      for (const [name, input] of Object.entries(refused)) {
        expect(await run(name, ...input), name).toMatchObject({ ok: false, error: { code } });
      }
      expect(await VendorRateCard.countDocuments()).toBe(0);
      expect(await VendorAvailability.countDocuments()).toBe(0);
    },
  );
});

describe("one vendor and another", () => {
  it("cannot see or change each other's rates, photos, days or requests", async () => {
    const a = await approvedVendor();
    const b = await approvedVendor();
    await as(a.email);
    const rate = (await run("submitRateAction", RATE)).data as string;
    await run("requestServicesAction", { serviceKeys: ["lighting"] });
    await run("setAvailabilityAction", { from: today, to: addDays(today, 1), state: "blocked" });
    const { assetId, photo } = await sendPhoto(a);

    await as(b.email);
    const strange = await upload(a);
    for (const [name, input] of [
      ["withdrawRateAction", rate],
      ["submitRateAction", { ...RATE, supersedesId: rate }],
      ["removePhotoAction", photo.id],
      ["addPhotoAction", { assetId: strange, serviceKey: "flower-decoration", captionEn: "", captionBn: "" }],
      ["withdrawServicesAction", undefined],
    ] as const) {
      expect(await run(name, input), name).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    }
    await run("setAvailabilityAction", { from: today, to: today, state: "available" });
    expect((await open(assetId)).status).toBe(404);

    const id = b.vendorId;
    expect(await listVendorRates(ctx, id)).toEqual([]);
    expect(await listPortfolio(ctx, id)).toEqual([]);
    expect(await getServiceRequest(ctx, id)).toBeNull();
    expect(await getVendorFigures(ctx, id)).toMatchObject({ rates: { waiting: 0 }, photos: { waiting: 0 } });
    expect((await listMarkedDays(ctx, a.vendorId, today, today))[0]).toMatchObject({ state: "blocked" });
    expect((await listVendorRates(ctx, a.vendorId))[0]).toMatchObject({ id: rate, status: "pending" });
  });

  it("receives no private field and not the owner's note (SEC-03)", async () => {
    const a = await approvedVendor();
    await Vendor.collection.updateOne({ _id: a.vendorId }, { $set: { ownerNotes: "PLANTED-NOTE" } });
    await as(a.email);
    await run("submitRateAction", RATE);
    await run("requestServicesAction", { serviceKeys: ["lighting"] });
    await run("setAvailabilityAction", { from: today, to: today, state: "busy" });
    await sendPhoto(a);
    const sent = await Promise.all([
      getVendorProfile(ctx, a.vendorId),
      listVendorRates(ctx, a.vendorId),
      getServiceRequest(ctx, a.vendorId),
      listPortfolio(ctx, a.vendorId),
      listMarkedDays(ctx, a.vendorId, today, today),
      getVendorFigures(ctx, a.vendorId),
    ]);
    expect(sent[1]).toHaveLength(1);
    expect(forbiddenIn(sent, { planted: ["PLANTED-NOTE"] })).toEqual([]);
  });
});

describe("a photo", () => {
  it("is private until the owner approves it, and again after it is taken down", async () => {
    const self = await approvedVendor();
    const customer = await registerCustomer(ctx);
    const { assetId, photo } = await sendPhoto(self);
    expect(await open(assetId)).toEqual({ status: 200, bytes: JPEG.length, cache: "private, no-store" });
    const outsiders = async () => {
      state.headers = new Headers();
      const visitor = await open(assetId);
      await as(customer.email);
      return [visitor.status, (await open(assetId)).status];
    };
    expect(await outsiders()).toEqual([404, 404]);

    await asOwner();
    expect((await open(assetId)).status).toBe(200);
    const answer = (from: string, to: string, reason = "") => run("decidePhotoAction", { id: photo.id, from, to, reason });
    expect(await answer("approved", "rejected", "x"), "not from a status it does not have").toMatchObject({ ok: false });
    expect(await answer("pending", "approved")).toMatchObject({ ok: true });
    expect(await outsiders()).toEqual([200, 200]);

    await setVendorStatus(self.userId, "suspended");
    expect(await outsiders(), "not while the vendor is suspended").toEqual([404, 404]);
    await setVendorStatus(self.userId, "approved");
    await as(OWNER.email, OWNER.password);
    expect(await answer("approved", "rejected"), "a reason is needed").toMatchObject({ ok: false });
    expect(await answer("approved", "rejected", "Guests can be recognised")).toMatchObject({ ok: true });
    expect(await outsiders()).toEqual([404, 404]);

    await as(self.email);
    const key = (await MediaAsset.findById(assetId).lean())!.key;
    expect(await run("removePhotoAction", photo.id)).toMatchObject({ ok: true });
    expect((await open(assetId)).status).toBe(404);
    expect(await storage.inspect(key, "private")).toBeNull();
  });

  it("is the only kind of file this address opens: documents, bills and unchecked files are not there", async () => {
    const self = await approvedVendor();
    const make = async (purpose: MediaPurpose, ownerKind: "business" | "vendor", status: "ready" | "pending") => {
      const _id = new Types.ObjectId();
      const key = `test/${_id.toHexString()}.jpg`;
      await storage.put(JPEG, { key, contentType: "image/jpeg", visibility: "private" });
      await MediaAsset.collection.insertOne({
        _id, ...ctx, key, purpose, ownerKind, status,
        ownerId: ownerKind === "vendor" ? self.vendorId : ctx.businessId,
        provider: "local", contentType: "image/jpeg", bytes: JPEG.length, name: "x.jpg", visibility: "private",
        archivedAt: null, isDemo: false, version: 0,
      });
      // Even a portfolio row that points at such a file must not open it.
      await VendorPortfolioItem.collection.insertOne({
        ...ctx, vendorId: self.vendorId, mediaAssetId: _id, serviceKey: "lighting", caption: {}, status: "approved",
        archivedAt: null, isDemo: false, version: 0,
      });
      return _id.toHexString();
    };
    const files = [
      await make("vendor_document", "vendor", "ready"),
      await make("bill", "business", "ready"),
      await make("vendor_portfolio", "vendor", "pending"),
    ];
    const customer = await registerCustomer(ctx);
    await createOwner(ctx, OWNER);
    const people = [null, [customer.email], [self.email], [OWNER.email, OWNER.password]] as const;
    for (const person of people) {
      if (person) await as(person[0], person[1]);
      else state.headers = new Headers();
      for (const file of [...files, id, "not-an-id"]) {
        expect(await open(file), `${person?.[0] ?? "a visitor"} ${file}`).toMatchObject({ status: 404, bytes: 0 });
      }
    }
    expect((await open(await make("vendor_portfolio", "vendor", "ready"))).status, "the check itself works").toBe(200);
  });
});
