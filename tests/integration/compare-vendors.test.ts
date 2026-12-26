import { Types } from "mongoose";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, toLocalDate } from "@/core/dates";
import { newRequestKey } from "@/core/money-form";
import { ask, caseOf, clearBookings, EVENT_DAY, newCustomer, newVendor, quickQuote, type TestCustomer, type TestVendor } from "../setup/bookings";
import { forbiddenIn } from "../setup/forbidden";
import { setupCatalogue, type TestOwner } from "../setup/pricing";
import { workKey } from "@/modules/assignments/constants";
import { VendorAssignment } from "@/modules/assignments/model";
import { findCandidates } from "@/modules/assignments/queries";
import { Booking } from "@/modules/bookings/model";
import { getCase } from "@/modules/bookings/queries";
import { getSiteNav } from "@/modules/content/site-nav";
import { Enquiry } from "@/modules/enquiries/model";
import { getEnquiry } from "@/modules/enquiries/queries";
import { EventPlan } from "@/modules/events/model";
import { findEventToChooseFor } from "@/modules/events/queries";
import { saveEventPlan, wishVendor } from "@/modules/events/service";
import { draftSaveInput, emptyDraft } from "@/modules/menus/draft";
import { ServiceZone } from "@/modules/pricing/model";
import { Review } from "@/modules/reviews/model";
import { compareHref, readComparison } from "@/modules/vendors/compare";
import { Vendor, VendorAvailability, VendorPortfolioItem, VendorRateCard } from "@/modules/vendors/model";
import { listPublicVendors, vendorsOnDay, wishesOf } from "@/modules/vendors/public";
import { featureVendor, moveFeatured, savePublicProfile } from "@/modules/vendors/public-profile";
import { getVendorRecord, listWebsiteVendors } from "@/modules/vendors/queries";
import { publicProfile } from "@/modules/vendors/schema";
import { decideVendor, setAvailability } from "@/modules/vendors/service";
import { createOwner } from "@/modules/users/service";
import { clearAccounts } from "../setup/auth";

/** §14.10: only vendors the owner has put on the website, with the owner's words and prices. */
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ set: () => {}, toString: () => "" }) }));
vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);

const OWNER = { name: "Owner", email: "owner@example.com", password: "owner password 1" };
const MODELS = [Review, VendorPortfolioItem, VendorRateCard, VendorAvailability, EventPlan, ServiceZone];
let owner: TestOwner;
let me: TestCustomer & { locale: "en" };

beforeAll(async () => {
  owner = await setupCatalogue();
  await Promise.all(MODELS.map((m) => m.init()));
});
beforeEach(async () => {
  await clearAccounts();
  await clearBookings();
  for (const m of MODELS) await m.collection.deleteMany({});
  owner = { ...owner, userId: await createOwner(owner, OWNER) };
  me = { ...(await newCustomer(owner)), locale: "en" };
});

const hex = (v: TestVendor) => v.vendorId.toHexString();
async function show(vendor: TestVendor, over: object = {}) {
  const record = (await getVendorRecord(owner, hex(vendor)))!;
  await savePublicProfile(owner, publicProfile.parse({ ...record.website, published: true, ...over }));
}
const names = async () => (await listPublicVendors(owner)).map((v) => v.name);

describe("who is on the website (CMP-02)", () => {
  it("nobody by themselves: the owner switches them on, and a suspended vendor is gone at once", async () => {
    const flowers = await newVendor(owner, ["decoration"], "Asha Flowers");
    expect(await names()).toEqual([]);
    expect(await getSiteNav(owner), "no menu entry for an empty page").not.toContain("compare");

    await show(flowers);
    expect(await names()).toEqual(["Asha Flowers"]);
    expect(await getSiteNav(owner)).toContain("compare");

    await decideVendor(owner, { id: hex(flowers), from: "approved", to: "suspended", reason: "Late twice" });
    expect(await names()).toEqual([]);
    expect(await listWebsiteVendors(owner)).toEqual([]);
    const record = (await getVendorRecord(owner, hex(flowers)))!;
    await expect(savePublicProfile(owner, publicProfile.parse({ ...record.website, published: true }))).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
  });

  it("needs a name, and refuses an old version of the record", async () => {
    const vendor = await newVendor(owner, ["decoration"]);
    const { website } = (await getVendorRecord(owner, hex(vendor)))!;
    expect(publicProfile.safeParse({ ...website, published: true, name: " " }).success).toBe(false);
    expect(publicProfile.safeParse({ ...website, prices: [{ serviceKey: "decoration", paise: 0 }] }).success, "0 is not a price").toBe(false);
    await show(vendor);
    await expect(savePublicProfile(owner, publicProfile.parse({ ...website, published: true }))).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

describe("what visitors see (CMP-01, CMP-03)", () => {
  it("the owner's words and prices, approved photos and zones; nothing private", async () => {
    const vendor = await newVendor(owner, ["decoration", "lighting"], "PLANTED Trading Name");
    const zoneId = new Types.ObjectId();
    await ServiceZone.collection.insertOne({ _id: zoneId, businessId: owner.businessId, slug: "kolkata", name: { en: "Kolkata", bn: "কলকাতা" }, archivedAt: null, active: true, version: 0 } as never);
    await Vendor.collection.updateOne({ _id: vendor.vendorId }, { $set: { zoneIds: [zoneId], areaNotes: "PLANTED-AREA call 9830099999", ownerNotes: "PLANTED-NOTE" } });
    await VendorRateCard.collection.insertOne({ businessId: owner.businessId, vendorId: vendor.vendorId, serviceKey: "decoration", title: "PLANTED-RATE", unit: "FIXED", ratePaise: 77_777_00, status: "approved", archivedAt: null, version: 0 } as never);
    const photo = (status: string) => ({ businessId: owner.businessId, vendorId: vendor.vendorId, mediaAssetId: new Types.ObjectId(), serviceKey: "decoration", caption: { en: status, bn: "" }, status, archivedAt: null, createdAt: new Date(), version: 0 });
    await VendorPortfolioItem.collection.insertMany([photo("approved"), photo("pending"), photo("rejected")] as never);
    await show(vendor, { name: "Asha Flowers", summaryEn: "Fresh flowers.", prices: [{ serviceKey: "decoration", paise: 15_000_00 }, { serviceKey: "lighting", paise: null }] });

    const list = await listPublicVendors(owner);
    expect(list).toMatchObject([
      {
        name: "Asha Flowers",
        summary: { en: "Fresh flowers.", bn: "Fresh flowers." },
        serviceKeys: ["decoration", "lighting"],
        areas: [{ en: "Kolkata", bn: "কলকাতা" }],
        prices: [{ serviceKey: "decoration", paise: 15_000_00 }],
        featured: false,
        ratings: [],
      },
    ]);
    expect(list[0]!.photos.map((p) => p.caption.en)).toEqual(["approved"]);
    expect(forbiddenIn(list, { planted: ["PLANTED", "9830", "7777700", vendor.email] })).toEqual([]);
  });

  it("reviews only once the owner shows them, and an average only from three", async () => {
    const vendor = await newVendor(owner, ["decoration"], "Asha Flowers");
    await show(vendor);
    const rate = async (rating: number, status: string) => {
      const id = await quickQuote(me);
      const row = await caseOf(id);
      const service = row.services[0]!;
      await VendorAssignment.collection.insertOne({
        businessId: owner.businessId, bookingId: row._id, vendorId: vendor.vendorId, serviceKeys: [workKey(service.key)], status: "completed", archivedAt: null, version: 0, quotes: [],
      } as never);
      await Booking.collection.updateOne({ _id: row._id }, { $set: { status: "COMPLETED" } });
      await Review.collection.insertOne({
        businessId: owner.businessId, bookingId: row._id, customerId: me.customerId, source: "customer", status, overall: rating, text: `${status} ${rating}`, displayName: "Ananya",
        perService: [{ categoryId: service.categoryId, rating }], photoAssetIds: [], locale: "en", featured: false, archivedAt: null, createdAt: new Date(), version: 0,
      } as never);
    };
    await rate(1, "pending");
    await rate(1, "hidden");
    expect((await listPublicVendors(owner))[0]!.ratings).toEqual([]);
    await rate(5, "approved");
    await rate(4, "approved");
    expect((await listPublicVendors(owner))[0]!.ratings).toMatchObject([{ average: null, count: 2 }]);
    await rate(4, "approved");
    const [rated] = await listPublicVendors(owner);
    expect(rated!.ratings).toMatchObject([{ serviceKey: "decoration", average: { value: 4.3, count: 3 }, count: 3 }]);
    expect(JSON.stringify(rated)).not.toMatch(/pending 1|hidden 1/);
  });

  it("about a day: free, not free or not known, without the reason", async () => {
    const [free, busy, away, silent] = [await newVendor(owner, ["decoration"]), await newVendor(owner, ["decoration"]), await newVendor(owner, ["decoration"]), await newVendor(owner, ["decoration"])];
    for (const [vendor, state] of [[free, "available"], [busy, "busy"], [away, "blocked"]] as const) {
      await setAvailability(vendor, { from: EVENT_DAY, to: EVENT_DAY, state });
    }
    const days = await vendorsOnDay(owner, [free, busy, away, silent].map(hex), EVENT_DAY);
    expect([...days.values()]).toEqual(["free", "taken", "taken", "unknown"]);
    expect([...(await vendorsOnDay(owner, [hex(busy)], addDays(EVENT_DAY, 1))).values()]).toEqual(["unknown"]);

    // Work from us makes a day busy, whatever the vendor marked.
    const id = await quickQuote(me);
    await Booking.collection.updateOne({ _id: new Types.ObjectId(id) }, { $set: { status: "QUOTATION_SENT" } });
    await VendorAvailability.collection.updateOne({ vendorId: free.vendorId }, { $set: { assignmentIds: [new Types.ObjectId()] } });
    expect((await vendorsOnDay(owner, [hex(free)], EVENT_DAY)).get(hex(free))).toBe("taken");
  });
});

describe("featured vendors (CMP-05)", () => {
  it("come first, in the owner's order, and stop when they leave the website", async () => {
    const a = await newVendor(owner, ["decoration"], "A");
    const b = await newVendor(owner, ["decoration"], "B");
    const c = await newVendor(owner, ["decoration"], "C");
    await expect(featureVendor(owner, { id: hex(c), featured: true }), "not on the website yet").rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
    for (const v of [a, b, c]) await show(v);
    expect(await names()).toEqual(["A", "B", "C"]);
    await featureVendor(owner, { id: hex(c), featured: true });
    await featureVendor(owner, { id: hex(b), featured: true });
    expect(await names()).toEqual(["C", "B", "A"]);
    await moveFeatured(owner, hex(b), "up");
    expect(await names()).toEqual(["B", "C", "A"]);
    expect((await listPublicVendors(owner)).map((v) => v.featured)).toEqual([true, true, false]);
    await show(b, { published: false });
    expect(await names()).toEqual(["C", "A"]);
    await show(b);
    expect(await names(), "not featured again by itself").toEqual(["C", "A", "B"]);
  });
});

describe("a wish (CMP-04)", () => {
  const draft = async () => (await saveEventPlan(me, draftSaveInput.parse({ id: "", draftKey: newRequestKey(), clientRev: 1, version: 0, editorId: newRequestKey(), draft: emptyDraft({ name: "Wedding", eventDate: EVENT_DAY }), shown: null }))).id;

  it("is kept on the customer's own draft, at most five, and changes no version", async () => {
    const vendors = [];
    for (let i = 0; i < 6; i++) vendors.push(await newVendor(owner, ["decoration"], `V${i}`));
    for (const v of vendors) await show(v);
    const id = await draft();
    const before = (await EventPlan.findById(id).lean())!.version;
    for (const v of vendors.slice(0, 5)) await wishVendor(me, id, hex(v), true);
    await wishVendor(me, id, hex(vendors[0]!), true); // again: nothing new, no error
    await expect(wishVendor(me, id, hex(vendors[5]!), true)).rejects.toMatchObject({ code: "VALIDATION" });
    await wishVendor(me, id, hex(vendors[1]!), false);
    const row = (await EventPlan.findById(id).lean())!;
    expect([row.preferredVendorIds.length, row.version]).toEqual([4, before]);
    expect(await findEventToChooseFor(me, id)).toMatchObject({ name: "Wedding", eventDate: EVENT_DAY, vendorIds: { length: 4 } });

    const stranger = await newCustomer(owner);
    expect(await findEventToChooseFor(stranger, id)).toBeNull();
    await expect(wishVendor({ ...stranger, locale: "en" } as never, id, hex(vendors[0]!), true)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await show(vendors[0]!, { published: false });
    expect((await wishesOf(owner, row.preferredVendorIds)).map((w) => w.name)).toEqual([null, "V2", "V3", "V4"]);
    await expect(wishVendor(me, id, hex(vendors[0]!), true)).rejects.toMatchObject({ code: "UNAVAILABLE" });
  });

  it("goes along with a quick quote, and the owner finds it when asking for prices", async () => {
    const [first, second] = [await newVendor(owner, ["decoration"], "Aaa"), await newVendor(owner, ["decoration"], "Zzz")];
    await expect(quickQuote(me, { vendors: [hex(second)] }), "not on the website").rejects.toMatchObject({ code: "VALIDATION" });
    expect(await Enquiry.countDocuments()).toBe(0);
    await show(second);
    const id = await quickQuote(me, { vendors: [hex(second)] });
    const booking = (await getCase(owner, id))!;
    expect((await getEnquiry(owner, booking.enquiryId))!.wishes).toEqual([{ id: hex(second), name: "Zzz" }]);
    const candidates = await findCandidates(owner, { ...booking, services: [{ key: "decoration" }] });
    expect(candidates.map((c) => [c.name, c.wished])).toEqual([["Zzz", true], ["Aaa", false]]);
    expect(await VendorAssignment.countDocuments(), "a wish asks nobody").toBe(0);
    await ask(owner, id, [first], ["decoration"]).catch(() => {}); // the owner may choose someone else
  });
});

describe("the address of a comparison", () => {
  const [a, b, c, d] = Array.from({ length: 4 }, () => new Types.ObjectId().toHexString()) as [string, string, string, string];
  it("holds three vendors, a service and a day, and drops what it does not know", () => {
    const state = readComparison({ service: "decoration", vendors: [a, b, "x", b, c, d].join(","), date: EVENT_DAY, event: "nonsense" });
    expect(state).toEqual({ service: "decoration", vendorIds: [a, b, c], date: EVENT_DAY, eventId: null });
    expect(readComparison(Object.fromEntries(new URL(`http://x${compareHref(state)}`).searchParams))).toEqual(state);
    expect(readComparison({ service: "x", date: addDays(toLocalDate(), -1) })).toEqual({ service: null, vendorIds: [], date: null, eventId: null });
    expect(compareHref(readComparison({}))).toBe("/compare");
  });
});