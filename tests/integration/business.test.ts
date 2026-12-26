import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Types } from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { BusinessContext } from "@/lib/db/scoped";
import type { StorageProvider } from "@/lib/storage";
import {
  chooseLogoAction,
  replaceLogoAction,
  saveBookingSettingsAction,
  saveBusinessProfileAction,
} from "@/modules/business/actions";
import { Business, Settings } from "@/modules/business/model";
import { getBookingSettings, getBrand, getBusinessProfile } from "@/modules/business/queries";
import { bookingSettings, businessProfile } from "@/modules/business/schema";
import { chooseLogo, replaceLogo, saveBookingSettings, saveBusinessProfile } from "@/modules/business/service";
import { getSetupSteps } from "@/modules/business/setup";
import { MediaAsset } from "@/modules/media/model";
import { startUpload } from "@/modules/media/service";
import { AuditLog } from "@/modules/system/model";
import { startRegistration } from "@/modules/users/service";
import { clearAccounts, customerData, headersFor, outbox, registerCustomer, registerVendor, setupBusiness, uniqueEmail } from "../setup/auth";

const state = vi.hoisted(() => ({ headers: new Headers(), storage: null as unknown }));
vi.mock("next/headers", () => ({ headers: async () => state.headers, cookies: async () => ({ set: () => {}, toString: () => state.headers.get("cookie") ?? "" }) }));
vi.mock("next/cache", () => ({ refresh: () => undefined, updateTag: () => undefined }));
vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);
vi.mock("@/lib/storage", async (original) => ({ ...(await original<object>()), getStorage: () => state.storage }));

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const HTML = new TextEncoder().encode("<script>alert(1)</script>");

let ctx: BusinessContext;
let owner: BusinessContext & { userId: Types.ObjectId };
let root: string;
let storage: StorageProvider;

beforeAll(async () => {
  root = await mkdtemp(path.join(tmpdir(), "sd-logo-"));
  const { createLocalProvider } = await import("@/lib/storage/local");
  storage = createLocalProvider({ root, secret: "s" });
  state.storage = storage;
});
afterAll(async () => rm(root, { recursive: true, force: true }));
beforeEach(async () => {
  await clearAccounts();
  await Promise.all([Business, Settings, MediaAsset].map((m) => m.collection.deleteMany({})));
  ctx = await setupBusiness();
  owner = { ...ctx, userId: new Types.ObjectId() };
  state.headers = new Headers();
});

const save = async (over: object) =>
  saveBusinessProfile(owner, businessProfile.parse({ ...(await getBusinessProfile(ctx)), ...over }));

async function uploadLogo(body: Uint8Array) {
  const media = { ...owner, ownerKind: "business" as const, ownerId: ctx.businessId };
  const { assetId } = await startUpload(media, { purpose: "logo", name: "logo.png", type: "image/png", size: body.length });
  const { key } = (await MediaAsset.findById(assetId).lean())!;
  await storage.put(body, { key, contentType: "image/png", visibility: "public" });
  return { id: new Types.ObjectId(assetId), key };
}

describe("Business Profile (ADM-02.s)", () => {
  it("keeps what was entered, and only the days that say something", async () => {
    const { hours } = await getBusinessProfile(ctx);
    hours[0] = { ...hours[0]!, open: "10:00", close: "20:00" };
    hours[6] = { ...hours[6]!, closed: true, open: "09:00" };
    await save({ phone: "98300 12345", addressEn: "1 Lake Road\nKolkata", hours, upiId: "sd@okbank", upiName: "S Das" });
    const row = (await Business.findById(ctx.businessId).lean())!;
    expect(row).toMatchObject({ phone: "+919830012345", address: { en: "1 Lake Road\nKolkata" }, upiId: "sd@okbank", email: null });
    expect(row.hours).toEqual([
      { day: 1, open: "10:00", close: "20:00", closed: false },
      { day: 0, open: null, close: null, closed: true },
    ]);
    expect((await getBusinessProfile(ctx)).phone).toBe("98300 12345");
  });

  it("refuses an outdated form and changes nothing", async () => {
    const old = await getBusinessProfile(ctx);
    await save({ phone: "9830012345" });
    await expect(saveBusinessProfile(owner, businessProfile.parse({ ...old, phone: "9831100000" }))).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect((await getBusinessProfile(ctx)).phone).toBe("98300 12345");
  });

  it("writes only the changed fields to the audit log, with old and new values", async () => {
    await save({ upiId: "first@okbank", upiName: "S Das" });
    await save({ upiId: "second@okbank" });
    const [last] = await AuditLog.find({ action: "business.profile_changed", businessId: ctx.businessId }).sort({ _id: -1 }).lean();
    expect(last).toMatchObject({ category: "settings", changes: [{ field: "upiId", from: "first@okbank", to: "second@okbank" }] });
  });

  it("puts the owner's name for the business into emails, in the reader's language", async () => {
    await save({ nameEn: "New Name Events", nameBn: "নতুন নাম" });
    const [en, bn] = [uniqueEmail("a"), uniqueEmail("b")];
    await startRegistration(ctx, { role: "customer", data: customerData(en) }, "en");
    await startRegistration(ctx, { role: "customer", data: customerData(bn) }, "bn");
    expect(outbox.find((m) => m.to === en)!.text).toContain("New Name Events");
    expect(outbox.find((m) => m.to === bn)!.text).toContain("নতুন নাম");
    await save({ nameBn: "" });
    outbox.length = 0;
    await startRegistration(ctx, { role: "customer", data: customerData(uniqueEmail("c")) }, "bn");
    expect(outbox[0]!.text).toContain("New Name Events");
  });
});

describe("logo (LOGO-07)", () => {
  it("shows an uploaded picture, and removes the old file when it is replaced", async () => {
    const first = await uploadLogo(PNG);
    await replaceLogo(owner, first.id);
    expect((await getBrand(ctx)).logo.imageUrl).toContain(first.key);
    const second = await uploadLogo(PNG);
    await replaceLogo(owner, second.id);
    expect((await getBrand(ctx)).logo.imageUrl).toContain(second.key);
    expect(await storage.inspect(first.key, "public")).toBeNull();
    await chooseLogo(owner, 1);
    expect((await getBrand(ctx)).logo).toEqual({ option: 1, imageUrl: null });
    expect(await MediaAsset.countDocuments({})).toBe(0);
  });

  it("keeps the logo in use when the new file is not a picture", async () => {
    const bad = await uploadLogo(HTML);
    await expect(replaceLogo(owner, bad.id)).rejects.toMatchObject({ messageKey: "validation.fileType" });
    expect((await getBrand(ctx)).logo).toEqual({ option: 3, imageUrl: null });
  });

  it("does not make the open profile form outdated", async () => {
    const open = await getBusinessProfile(ctx);
    await chooseLogo(owner, 2);
    await saveBusinessProfile(owner, businessProfile.parse({ ...open, phone: "9830012345" }));
    expect((await getBrand(ctx)).logo.option).toBe(2);
  });
});

describe("settings and setup guide (ADM-03, ADM-06)", () => {
  it("saves the booking settings and refuses an outdated form", async () => {
    const form = await getBookingSettings(ctx);
    expect(form).toMatchObject({ quotationValidityDays: "7", defaultAdvancePercent: "30", balanceDueDays: "0", minNoticeDays: "3", maxEventsPerDay: "" });
    const input = bookingSettings.parse({ ...form, defaultAdvancePercent: "40", balanceDueDays: "5", maxEventsPerDay: "2" });
    await saveBookingSettings(owner, input);
    expect(await Settings.findOne({ businessId: ctx.businessId }).lean()).toMatchObject({ defaultAdvancePercentBp: 4000, balanceDueDays: 5, maxEventsPerDay: 2 });
    await expect(saveBookingSettings(owner, input)).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("ticks a step only when its details are there", async () => {
    const done = async () => (await getSetupSteps(ctx)).filter((s) => s.done).map((s) => s.key);
    expect(await done()).toEqual([]);
    await save({ phone: "9830012345", email: "hello@example.com" });
    expect(await done()).toEqual([]);
    await save({ addressEn: "1 Lake Road, Kolkata", upiId: "sd@okbank", upiName: "S Das" });
    await saveBookingSettings(owner, bookingSettings.parse(await getBookingSettings(ctx)));
    expect(await done()).toEqual(["profile", "upi", "settings"]);
  });
});

it("lets nobody but the owner change any of it (SEC-01)", async () => {
  const profile = await getBusinessProfile(ctx);
  const settings = await getBookingSettings(ctx);
  const customer = await registerCustomer(ctx);
  const vendor = await registerVendor(ctx);
  for (const headers of [new Headers(), await headersFor(customer.email), await headersFor(vendor.email)]) {
    state.headers = headers;
    const results = await Promise.all([
      saveBusinessProfileAction({ ...profile, upiId: "thief@okbank", upiName: "Thief" }),
      chooseLogoAction(1),
      replaceLogoAction(new Types.ObjectId().toHexString()),
      saveBookingSettingsAction({ ...settings, defaultAdvancePercent: "0" }),
    ]);
    expect(results.map((r) => r.ok)).toEqual([false, false, false, false]);
    const codes = results.map((r) => (r.ok ? "" : r.error.code));
    expect(new Set(codes).size, codes.join()).toBe(1);
    expect(["UNAUTHENTICATED", "NOT_FOUND"]).toContain(codes[0]);
  }
  expect(await getBusinessProfile(ctx)).toEqual(profile);
  expect(await getBookingSettings(ctx)).toEqual(settings);
});
