import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Types } from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as openPhoto } from "@/app/api/photos/[assetId]/route";
import { GET as poll } from "@/app/api/poll/tracker/[bookingId]/route";
import { formatTime, toLocalDate } from "@/core/dates";
import type { MediaPurpose } from "@/core/media";
import type { StorageProvider } from "@/lib/storage";
import { workKey } from "@/modules/assignments/constants";
import { TrackerUpdate, VendorAssignment } from "@/modules/assignments/model";
import { correctionForm, dayForm } from "@/modules/assignments/schema";
import { reportProgress } from "@/modules/assignments/service";
import { correctUpdate, reportDay } from "@/modules/assignments/tracker";
import { getEventDay, getTracker, stepsOfEvent } from "@/modules/assignments/tracker-queries";
import { Booking } from "@/modules/bookings/model";
import { getMyBooking } from "@/modules/bookings/queries";
import { MediaAsset } from "@/modules/media/model";
import { type MediaOwner, startUpload } from "@/modules/media/service";
import { Notification } from "@/modules/notifications/model";
import { AuditLog } from "@/modules/system/model";
import { createOwner } from "@/modules/users/service";
import { clearAccounts, headersFor } from "../setup/auth";
import { ask, caseOf, clearBookings, newCustomer, newVendor, ownerCase, type TestCustomer, type TestVendor, work } from "../setup/bookings";
import { forbiddenIn } from "../setup/forbidden";
import { setupCatalogue, type TestOwner } from "../setup/pricing";

/** §14.12: the day of the event, from the reports of the owner and the assigned vendor. */
const state = vi.hoisted(() => ({ headers: new Headers(), storage: null as unknown }));
vi.mock("next/headers", () => ({
  headers: async () => state.headers,
  cookies: async () => ({ set: () => {}, toString: () => state.headers.get("cookie") ?? "" }),
}));
vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);
vi.mock("@/lib/storage", async (original) => ({ ...(await original<object>()), getStorage: () => state.storage }));

const OWNER = { name: "Owner", email: "owner@example.com", password: "owner password 1" };
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
let owner: TestOwner;
let me: TestCustomer;
let root: string;
let storage: StorageProvider;

beforeAll(async () => {
  owner = await setupCatalogue();
  await MediaAsset.init();
  root = await mkdtemp(path.join(tmpdir(), "sd-tracker-"));
  const { createLocalProvider } = await import("@/lib/storage/local");
  storage = createLocalProvider({ root, secret: "s" });
  state.storage = storage;
});
afterAll(async () => rm(root, { recursive: true, force: true }));
beforeEach(async () => {
  await clearAccounts();
  await clearBookings();
  await MediaAsset.collection.deleteMany({});
  owner = { ...owner, userId: await createOwner(owner, OWNER) };
  me = await newCustomer(owner);
  state.headers = new Headers();
});

/** A decoration booking whose vendor is at work. */
async function running(status = "IN_PROGRESS"): Promise<{ id: string; vendor: TestVendor; job: string }> {
  const id = await ownerCase(owner, me);
  const need = workKey((await caseOf(id)).services[0]!.key);
  const vendor = await newVendor(owner, [need]);
  await ask(owner, id, [vendor], [need]);
  const job = (await work(vendor)).id;
  await VendorAssignment.collection.updateOne({ _id: new Types.ObjectId(job) }, { $set: { status: "in_progress" } });
  await Booking.collection.updateOne({ _id: new Types.ObjectId(id) }, { $set: { status } });
  return { id, vendor, job };
}
const vendorSays = (vendor: TestVendor, job: string, step: "decoration_completed" | "progress_note", over: object = {}) =>
  reportProgress(vendor, { id: job, step, note: "", photoAssetId: "", ...over });
const ownerSays = (bookingId: string, step: string, over: object = {}) => reportDay(owner, dayForm.parse({ bookingId, step, note: "", photoAssetId: "", ...over }));
const correct = (id: string, over: object) => correctUpdate(owner, correctionForm.parse({ id, reason: "Wrong button", ...over }));
const done = async (id: string) => (await getTracker(me, id))!.steps.filter((s) => s.at).map((s) => s.step);
const newest = async () => (await TrackerUpdate.findOne().sort({ _id: -1 }).lean())!._id.toHexString();
async function upload(who: Omit<MediaOwner, "businessId">, purpose: MediaPurpose): Promise<string> {
  const { assetId } = await startUpload({ ...who, businessId: owner.businessId }, { purpose, name: "a.jpg", type: "image/jpeg", size: JPEG.length } as never);
  const asset = (await MediaAsset.findById(assetId).lean())!;
  await storage.put(JPEG, { key: asset.key, contentType: "image/jpeg", visibility: "private" });
  return assetId;
}

describe("steps (TRK-01)", () => {
  const steps = (...keys: string[]) => stepsOfEvent({ services: keys.map((key) => ({ key })) } as never);
  it("are only those that belong to what is booked", () => {
    expect(steps("decoration")).toEqual(["vendor_arrived", "decoration_completed"]);
    expect(steps("photography-videography")).toEqual(["vendor_arrived", "photographer_arrived"]);
    expect(steps("catering", "decoration", "photography-videography")).toEqual(["vendor_arrived", "decoration_completed", "catering_ready", "photographer_arrived", "food_service_started"]);
    expect(steps("something the owner added")).toEqual(["vendor_arrived"]);
  });
});

describe("who reports, and who reads (TRK-02)", () => {
  it("vendor and owner fill the same list; the customer sees steps and times, no name and no note", async () => {
    const { id, vendor, job } = await running();
    expect(await getTracker(me, id)).toMatchObject({ state: "live", updatedAt: null, steps: [{ step: "vendor_arrived", at: null }, { step: "decoration_completed", at: null }, { step: "event_completed", at: null }] });
    await vendorSays(vendor, job, "decoration_completed", { note: "PLANTED-VENDOR" });
    await ownerSays(id, "vendor_arrived", { note: "PLANTED-OWNER" });
    const seen = await getTracker(me, id);
    expect(seen!.steps.filter((s) => s.at).map((s) => s.step)).toEqual(["vendor_arrived", "decoration_completed"]);
    expect(forbiddenIn(seen, { planted: ["PLANTED-VENDOR", "PLANTED-OWNER", "Test Flowers"] })).toEqual([]);
    expect((await getEventDay(owner, id)).updates.map((u) => u.who).sort()).toEqual(["Test Flowers", "You"]);
    const told = await Notification.find({ recipientUserId: me.userId, type: "eventProgress" }).lean();
    expect(told).toHaveLength(2);
    expect(told[0]!.link).toBe(`/account/bookings/${id}/tracker`);
  });

  it("a step both report is one step, and steps that were not booked are refused", async () => {
    const { id, vendor, job } = await running();
    await vendorSays(vendor, job, "decoration_completed");
    await ownerSays(id, "decoration_completed");
    expect(await TrackerUpdate.countDocuments()).toBe(1);
    await expect(ownerSays(id, "catering_ready")).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
    await expect(ownerSays(id, "event_completed")).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
    await expect(ownerSays(id, "progress_note")).rejects.toMatchObject({ code: "VALIDATION" });
  });

  it("nothing is reported before the confirmation or after the end, and a stranger finds nothing", async () => {
    for (const status of ["UNDER_REVIEW", "AWAITING_ADVANCE", "COMPLETED", "CANCELLED"]) {
      const { id } = await running(status);
      await expect(ownerSays(id, "vendor_arrived"), status).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
      if (status !== "COMPLETED") expect(await getTracker(me, id), status).toBeNull();
    }
    const { id } = await running();
    expect(await getTracker(await newCustomer(owner), id)).toBeNull();
    expect(await getTracker(me, "x")).toBeNull();
  });

  it("opens on the day itself, before anybody has reported", async () => {
    const { id } = await running("PREPARATION");
    expect((await getTracker(me, id))!.state).toBe("before");
    expect((await getMyBooking(me, id))!.eventDay).toBe(false);
    await Booking.collection.updateOne({ _id: new Types.ObjectId(id) }, { $set: { eventDate: toLocalDate() } });
    expect((await getTracker(me, id))!.state).toBe("live");
    expect((await getMyBooking(me, id))!.eventDay).toBe(true);
  });
});

describe("corrections (TRK-03)", () => {
  it("take a step back for everybody, keep the first report and the reason, and let it be reported again", async () => {
    const { id, vendor, job } = await running();
    await vendorSays(vendor, job, "decoration_completed", { note: "Ready" });
    const first = await newest();
    await correct(first, { how: "undo", reason: "One side is missing" });
    expect(await done(id)).toEqual([]);
    expect((await getMyBooking(me, id))!.progress).toEqual([]);
    expect((await TrackerUpdate.findById(first).lean())!).toMatchObject({ step: "decoration_completed", note: "Ready" });
    expect((await getEventDay(owner, id)).updates).toMatchObject([{ replaced: { how: "taken back", reason: "One side is missing" } }]);
    expect(JSON.stringify(await AuditLog.findOne({ action: "tracker.taken_back" }).lean())).toContain("One side is missing");
    await expect(correct(first, { how: "undo" }), "corrected already").rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
    await vendorSays(vendor, job, "decoration_completed");
    expect(await done(id)).toEqual(["decoration_completed"]);
  });

  it("put a time right, but never into the future", async () => {
    const { id } = await running();
    await ownerSays(id, "vendor_arrived");
    await expect(correct(await newest(), { how: "time", time: "23:59" }).then(() => toLocalDate())).rejects.toMatchObject({ code: "VALIDATION" });
    await correct(await newest(), { how: "time", time: "00:00" });
    const [step] = (await getTracker(me, id))!.steps;
    expect(formatTime(new Date(step!.at!), "en")).toBe(formatTime("00:00", "en"));
    expect((await getEventDay(owner, id)).updates.filter((u) => !u.replaced)).toHaveLength(1);
  });

  it("two corrections at the same moment are one", async () => {
    const { id } = await running();
    await ownerSays(id, "vendor_arrived");
    const row = await newest();
    const results = await Promise.allSettled([correct(row, { how: "undo" }), correct(row, { how: "undo" })]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await TrackerUpdate.countDocuments()).toBe(2);
  });
});

describe("photos", () => {
  it("of the owner reach the customer until they are taken back; those of a vendor never do", async () => {
    const { id, vendor, job } = await running();
    const theirs = await upload({ userId: vendor.userId, ownerKind: "vendor", ownerId: vendor.vendorId }, "tracker_photo");
    await vendorSays(vendor, job, "progress_note", { photoAssetId: theirs });
    // Even when the owner corrects the time of that report.
    await correct(await newest(), { how: "time", time: "00:00" });
    const mine = await upload({ userId: owner.userId, ownerKind: "business", ownerId: owner.businessId }, "event_photo");
    await ownerSays(id, "progress_note", { photoAssetId: mine });
    const report = await newest();
    expect((await getTracker(me, id))!.photos.map((p) => p.src)).toEqual([`/api/photos/${mine}`]);

    const open = async (assetId: string) => (await openPhoto(new Request(`http://x/api/photos/${assetId}`), { params: Promise.resolve({ assetId }) })).status;
    const stranger = await newCustomer(owner);
    expect([await open(mine), await open(theirs)], "a visitor").toEqual([404, 404]);
    for (const [email, password, expected] of [[me.email, undefined, [200, 404]], [stranger.email, undefined, [404, 404]], [vendor.email, undefined, [404, 200]], [OWNER.email, OWNER.password, [200, 200]]] as const) {
      state.headers = await headersFor(email, password);
      expect([await open(mine), await open(theirs)], email).toEqual(expected);
    }
    await correct(report, { how: "undo" });
    state.headers = await headersFor(me.email);
    expect(await open(mine), "taken back").toBe(404);
  });
});

describe("asking for news (TRK-04)", () => {
  const ask15 = async (id: string, stamp = "") => {
    const response = await poll(new Request(`http://x/api/poll/tracker/${id}?stamp=${encodeURIComponent(stamp)}`), { params: Promise.resolve({ bookingId: id }) });
    return { status: response.status, body: (await response.json()) as { now?: number; tracker?: { stamp: string } | null } };
  };
  it("answers the customer only, and with nothing but the time when nothing is new", async () => {
    const { id, vendor } = await running();
    expect((await ask15(id)).status, "a visitor").toBe(401);
    for (const [email, password] of [[vendor.email], [(await newCustomer(owner)).email], [OWNER.email, OWNER.password]] as const) {
      state.headers = await headersFor(email, password);
      expect((await ask15(id)).status, email).toBe(404);
    }
    state.headers = await headersFor(me.email);
    const { stamp } = (await ask15(id)).body.tracker!;
    expect((await ask15(id, stamp)).body.tracker).toBeNull();
    await ownerSays(id, "vendor_arrived");
    const news = (await ask15(id, stamp)).body.tracker!;
    expect(news.stamp).not.toBe(stamp);
    await correct(await newest(), { how: "undo" });
    expect((await ask15(id, news.stamp)).body.tracker, "a correction is news").not.toBeNull();
  });
});
