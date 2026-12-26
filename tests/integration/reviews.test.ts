import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Types } from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as openPhoto } from "@/app/api/photos/[assetId]/route";
import { addDays, toLocalDate } from "@/core/dates";
import type { StorageProvider } from "@/lib/storage";
import { workKey } from "@/modules/assignments/constants";
import { VendorAssignment } from "@/modules/assignments/model";
import { pastWork } from "@/modules/assignments/queries";
import { runDailyJob } from "@/modules/bookings/daily";
import { Booking } from "@/modules/bookings/model";
import { ServicePricingRule } from "@/modules/catalog/model";
import { servicePriceInput } from "@/modules/catalog/schema";
import { saveServicePrice } from "@/modules/catalog/service";
import { MediaAsset } from "@/modules/media/model";
import { startUpload } from "@/modules/media/service";
import { Notification } from "@/modules/notifications/model";
import { submitReview } from "@/modules/reviews/customer-service";
import { Review } from "@/modules/reviews/model";
import { getReviewPage, listPublicReviews, listReviews } from "@/modules/reviews/queries";
import { reviewForm } from "@/modules/reviews/schema";
import { replyToReview, saveTestimonial, setReviewFeatured, setReviewShown } from "@/modules/reviews/service";
import { ratingsOfVendors } from "@/modules/reviews/vendor-ratings";
import { AuditLog } from "@/modules/system/model";
import { createOwner, deleteCustomerAccount } from "@/modules/users/service";
import { clearAccounts, headersFor } from "../setup/auth";
import { ask, caseOf, clearBookings, newCustomer, newVendor, ownerCase, type TestCustomer, type TestVendor } from "../setup/bookings";
import { forbiddenIn } from "../setup/forbidden";
import { rule, serviceId, servicePrice, setupCatalogue, type TestOwner } from "../setup/pricing";

/** §18.2: a review comes from a completed booking, once; nobody changes it; the owner decides whether it is shown. */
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
let mandap: string;
let me: TestCustomer & { locale: "en" };
let root: string;
let storage: StorageProvider;

beforeAll(async () => {
  owner = await setupCatalogue();
  mandap = await serviceId("mandap");
  await Promise.all([Review, MediaAsset].map((m) => m.init()));
  root = await mkdtemp(path.join(tmpdir(), "sd-reviews-"));
  const { createLocalProvider } = await import("@/lib/storage/local");
  storage = createLocalProvider({ root, secret: "s" });
  state.storage = storage;
});
afterAll(async () => rm(root, { recursive: true, force: true }));
beforeEach(async () => {
  await clearAccounts();
  await clearBookings();
  for (const m of [Review, MediaAsset]) await m.collection.deleteMany({});
  owner = { ...owner, userId: await createOwner(owner, OWNER) };
  await ServicePricingRule.collection.deleteMany({});
  await saveServicePrice(owner, servicePriceInput.parse(servicePrice(mandap, { rule: rule({ type: "FIXED", price: "20000" }) })));
  me = { ...(await newCustomer(owner)), locale: "en" };
  state.headers = new Headers();
});

/** An event that is over, with the work of its vendor. */
async function finished(who: TestCustomer = me): Promise<{ id: string; categoryId: string; vendor: TestVendor }> {
  const id = await ownerCase(owner, who);
  const service = (await caseOf(id)).services[0]!;
  const vendor = await newVendor(owner, [workKey(service.key)]);
  await ask(owner, id, [vendor], [workKey(service.key)]);
  await VendorAssignment.collection.updateMany({ bookingId: new Types.ObjectId(id) }, { $set: { status: "completed", respondedAt: new Date() } });
  await Booking.collection.updateOne({ _id: new Types.ObjectId(id) }, { $set: { status: "COMPLETED", completedAt: new Date(Date.now() - 2 * 86_400_000) } });
  return { id, categoryId: service.categoryId.toHexString(), vendor };
}
const words = (bookingId: string, over: object = {}) =>
  reviewForm.parse({ bookingId, overall: 5, services: [], text: "Everything was lovely.", name: "Ananya", photoIds: [], ...over });
const only = async () => (await Review.findOne().lean())!;
const now = async () => ({ id: (await only())._id.toHexString(), version: (await only()).version });

async function upload(self: TestCustomer): Promise<string> {
  const { assetId } = await startUpload({ ...self, ownerKind: "customer", ownerId: self.customerId }, { purpose: "review_photo", name: "us.jpg", type: "image/jpeg", size: JPEG.length });
  const asset = (await MediaAsset.findById(assetId).lean())!;
  await storage.put(JPEG, { key: asset.key, contentType: "image/jpeg", visibility: "private" });
  return assetId;
}
const photo = async (assetId: string) =>
  (await openPhoto(new Request(`http://x/api/photos/${assetId}`), { params: Promise.resolve({ assetId }) })).status;

describe("writing a review (REV-01)", () => {
  it("only for one's own completed booking, once, and the owner is told", async () => {
    const early = await ownerCase(owner, me);
    await expect(submitReview(me, words(early))).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
    expect(await getReviewPage({ ...me, name: "Ananya" }, early)).toMatchObject({ open: false, review: null });

    const { id, categoryId } = await finished();
    const stranger = { ...(await newCustomer(owner)), locale: "en" as const };
    await expect(submitReview(stranger, words(id))).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await getReviewPage({ ...stranger, name: "X" }, id)).toBeNull();
    await expect(submitReview(me, words(id, { services: [{ categoryId: new Types.ObjectId().toHexString(), rating: 4 }] }))).rejects.toMatchObject({ code: "VALIDATION" });

    await submitReview(me, words(id, { overall: 4, services: [{ categoryId, rating: 3 }] }));
    await expect(submitReview(me, words(id))).rejects.toMatchObject({ code: "DUPLICATE" });
    expect(await getReviewPage({ ...me, name: "Ananya" }, id)).toMatchObject({ open: true, review: { status: "pending", overall: 4, services: [{ categoryId, rating: 3 }] } });
    expect((await Notification.find({ recipientUserId: owner.userId, type: "newReview" }).lean()).map((n) => n.params)).toMatchObject([{ name: "Ananya", rating: "4" }]);
  });

  it("two at the same moment are one review", async () => {
    const { id } = await finished();
    const results = await Promise.allSettled([submitReview(me, words(id)), submitReview(me, words(id))]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await Review.countDocuments()).toBe(1);
  });

  it("needs stars and words, and takes at most four photos", () => {
    const id = new Types.ObjectId().toHexString();
    const parse = (over: object) => reviewForm.safeParse({ bookingId: id, overall: 5, services: [], text: "x", name: "A", photoIds: [], ...over }).success;
    expect(parse({})).toBe(true);
    for (const bad of [{ overall: 0 }, { overall: 6 }, { overall: 4.5 }, { text: " " }, { name: "" }, { photoIds: Array(5).fill(id) }, { services: [{ categoryId: id, rating: 1 }, { categoryId: id, rating: 5 }] }]) {
      expect(parse(bad), JSON.stringify(bad)).toBe(false);
    }
  });
});

describe("the owner decides what is shown (REV-02)", () => {
  it("nobody reads it before that; few stars are hidden only with a reason; the words stay as they are", async () => {
    const { id } = await finished();
    await submitReview(me, words(id, { overall: 2, text: "The food was late." }));
    expect((await listPublicReviews(owner)).items).toEqual([]);
    await expect(setReviewFeatured(owner, { ...(await now()), featured: true })).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
    await expect(setReviewShown(owner, { ...(await now()), show: false, reason: "  " })).rejects.toMatchObject({ code: "VALIDATION" });

    await setReviewShown(owner, { ...(await now()), show: true });
    await replyToReview(owner, { ...(await now()), text: "We are sorry." });
    await setReviewFeatured(owner, { ...(await now()), featured: true });
    const shown = await listPublicReviews(owner);
    expect(shown.items).toMatchObject([{ external: false, rating: 2, text: "The food was late.", reply: "We are sorry.", featured: true }]);
    expect(forbiddenIn(shown, { planted: [me.email, "9830012345", id, me.customerId.toHexString()] })).toEqual([]);

    await setReviewShown(owner, { ...(await now()), show: false, reason: "Names another guest" });
    expect((await listPublicReviews(owner)).items).toEqual([]);
    expect(await only()).toMatchObject({ status: "hidden", featured: false, hiddenReason: "Names another guest", overall: 2, text: "The food was late." });
    expect(JSON.stringify(await AuditLog.findOne({ action: "review.hidden" }).lean())).toContain("Names another guest");
    expect(JSON.stringify(await getReviewPage({ ...me, name: "A" }, id)), "the customer is not told the owner's note").not.toContain("Names another guest");

    const form = { id: (await now()).id, version: (await now()).version, name: "X", date: "2025-01-01", eventTypeId: "", text: "Perfect", locale: "en" as const, permissionNote: "x", permission: true as const };
    await expect(saveTestimonial(owner, form)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await listReviews(owner))[0]).toMatchObject({ overall: 2, status: "hidden", booking: { id } });
  });

  it("the stars cannot be changed even by a careless update", async () => {
    const { id } = await finished();
    await submitReview(me, words(id, { overall: 1 }));
    await Review.updateOne({}, { $set: { overall: 5 } }).catch(() => null);
    expect((await only()).overall).toBe(1);
  });
});

describe("photos with a review", () => {
  it("are for the customer and the owner, and for everyone only while the review is shown", async () => {
    const { id } = await finished();
    const stranger = await newCustomer(owner);
    const theirs = await upload(stranger);
    await expect(submitReview(me, words(id, { photoIds: [theirs] })), "someone else's file").rejects.toMatchObject({ code: "NOT_FOUND" });
    const mine = await upload(me);
    await submitReview(me, words(id, { photoIds: [mine] }));

    const seenBy = async () => {
      const result: Record<string, number> = {};
      state.headers = new Headers();
      result.visitor = await photo(mine);
      for (const [name, email, password] of [["me", me.email], ["stranger", stranger.email], ["owner", OWNER.email, OWNER.password]] as const) {
        state.headers = await headersFor(email, password);
        result[name] = await photo(mine);
      }
      return result;
    };
    const closed = { visitor: 404, stranger: 404, me: 200, owner: 200 };
    expect(await seenBy()).toEqual(closed);
    await setReviewShown(owner, { ...(await now()), show: true });
    expect(await seenBy()).toEqual({ visitor: 200, stranger: 200, me: 200, owner: 200 });
    await setReviewShown(owner, { ...(await now()), show: false });
    expect(await seenBy()).toEqual(closed);
  });
});

describe("what a vendor learns (VEN-10)", () => {
  it("ratings of their own service once approved, without the customer; the owner sees them at once", async () => {
    const { id, categoryId, vendor } = await finished();
    const other = await newVendor(owner, ["catering"], "Other");
    await submitReview(me, words(id, { overall: 5, services: [{ categoryId, rating: 4 }], name: "PLANTED-NAME" }));
    const both = [vendor.vendorId, other.vendorId];
    const key = (v: TestVendor) => v.vendorId.toHexString();
    expect((await ratingsOfVendors(vendor, both, true)).get(key(vendor))).toEqual([]);
    expect((await pastWork(owner, both)).get(key(vendor))).toMatchObject({ completed: 1, rating: { value: 4, count: 1 } });

    await setReviewShown(owner, { ...(await now()), show: true });
    const seen = await ratingsOfVendors(vendor, both, true);
    expect(seen.get(key(vendor))).toMatchObject([{ rating: 4, text: "Everything was lovely." }]);
    expect(seen.get(key(other))).toEqual([]);
    expect(forbiddenIn(seen.get(key(vendor)), { planted: ["PLANTED-NAME", me.email, id, me.customerId.toHexString()] })).toEqual([]);
  });
});

describe("asking for a review, and forgetting one", () => {
  it("asks once, the day after, and not when there is a review already", async () => {
    await finished();
    const other = { ...(await newCustomer(owner)), locale: "en" as const };
    const done = await finished(other);
    await submitReview(other, words(done.id));
    await runDailyJob(owner);
    await runDailyJob(owner, new Date(`${addDays(toLocalDate(), 1)}T06:00:00Z`));
    const asked = await Notification.find({ type: "reviewRequest" }).lean();
    expect(asked.map((n) => n.recipientUserId.toHexString())).toEqual([me.userId.toHexString()]);
    expect(asked[0]!.link).toMatch(/\/account\/bookings\/[a-f0-9]{24}\/review$/);
  });

  it("takes name, words and photos away with the account", async () => {
    const { id, categoryId } = await finished();
    const file = await upload(me);
    await submitReview(me, words(id, { text: "Private words", photoIds: [file], services: [{ categoryId, rating: 4 }] }));
    await setReviewShown(owner, { ...(await now()), show: true });
    await deleteCustomerAccount(owner, me.customerId);
    const left = await only();
    expect(JSON.stringify(left)).not.toMatch(/Private words|Ananya/);
    expect(left).toMatchObject({ status: "hidden", photoAssetIds: [], overall: 5 });
    expect(await MediaAsset.countDocuments()).toBe(0);
    expect((await listPublicReviews(owner)).items).toEqual([]);
  });
});
