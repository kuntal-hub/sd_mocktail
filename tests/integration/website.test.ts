import { randomUUID } from "node:crypto";
import { Types } from "mongoose";
import sharp from "sharp";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { BusinessContext } from "@/lib/db/scoped";
import { Booking, StatusHistory } from "@/modules/bookings/model";
import { BLOCK_KEYS, POLICY_KEYS } from "@/modules/content/blocks";
import { SiteContent } from "@/modules/content/model";
import { countDraftPolicies, getBlockForm, getPublicBlock } from "@/modules/content/queries";
import { contentBlock } from "@/modules/content/schema";
import { saveContentBlock } from "@/modules/content/service";
import { Customer } from "@/modules/customers/model";
import { ContactMessage, Enquiry } from "@/modules/enquiries/model";
import { getEnquiry, listContactMessages, listEnquiries } from "@/modules/enquiries/queries";
import { contactForm, quickQuoteForm } from "@/modules/enquiries/schema";
import { forgetEnquirer, submitContactMessage, submitQuickQuote } from "@/modules/enquiries/service";
import { GalleryItem } from "@/modules/gallery/model";
import { listPublicGallery } from "@/modules/gallery/queries";
import { bulkTags, publishItems } from "@/modules/gallery/schema";
import {
  addYoutubeItem,
  archiveGalleryItems,
  createGalleryItem,
  moveGalleryItem,
  publishGalleryItems,
  tagGalleryItems,
  tagsFromSlugs,
  unpublishGalleryItems,
} from "@/modules/gallery/service";
import { storePicture } from "@/modules/media/service";
import { Notification } from "@/modules/notifications/model";
import { Review } from "@/modules/reviews/model";
import { getTestimonialForm, listPublicReviews } from "@/modules/reviews/queries";
import { testimonialForm } from "@/modules/reviews/schema";
import { saveTestimonial, setReviewFeatured, setReviewShown } from "@/modules/reviews/service";
import { Theme } from "@/modules/themes/model";
import { listPublicThemes } from "@/modules/themes/queries";
import { ensureThemes } from "@/modules/themes/service";
import { createOwner } from "@/modules/users/service";
import { User } from "@/modules/users/model";
import { runSeedSteps } from "../../scripts/lib/seed-steps";
import { clearAccounts, outbox, setupBusiness } from "../setup/auth";

vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);

let ctx: BusinessContext;
let owner: BusinessContext & { userId: Types.ObjectId };
const other: BusinessContext = { businessId: new Types.ObjectId() };
const mine = [Enquiry, Booking, StatusHistory, ContactMessage, GalleryItem, Review, SiteContent];

beforeAll(async () => {
  ctx = await setupBusiness();
  await Promise.all([...mine, Theme].map((m) => m.init()));
  await runSeedSteps(ctx);
});
beforeEach(async () => {
  await clearAccounts();
  for (const m of mine) await m.collection.deleteMany({});
  await createOwner(ctx, { name: "Owner", email: "owner@example.com", password: "owner password 1" });
  owner = { ...ctx, userId: (await User.findOne({ role: "owner" }).lean())!._id };
});

const quote = (over: object = {}) => ({
  eventType: "wedding",
  date: "2099-02-14",
  place: "Salt Lake, Kolkata",
  guests: "350",
  services: ["catering", "decoration"],
  service: "",
  theme: "royal",
  vendors: [], dishes: ["kosha", "pulao"],
  message: "Evening event",
  name: "Mita Roy",
  phone: "98300 11111",
  email: "mita@example.com",
  locale: "bn",
  website: "",
  elapsedMs: 9000,
  key: randomUUID(),
  ...over,
});
const send = (over: object = {}) => submitQuickQuote(ctx, quickQuoteForm.parse(quote(over)), null);
const contact = (over: object = {}) => ({
  name: "Rahul",
  phone: "9830022222",
  email: "",
  message: "Do you serve Howrah?",
  locale: "en",
  website: "",
  elapsedMs: 9000,
  key: randomUUID(),
  ...over,
});

describe("quick quote (PUB-14, D-073)", () => {
  it("saves the enquiry, its booking case with history, the customer and the owner's notification", async () => {
    const number = await send();
    expect(number).toMatch(/^SD-ENQ-\d{4}-\d{4,}$/);
    const { items } = await listEnquiries(ctx, 1);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ number, name: "Mita Roy", event: "Wedding", guests: 350, status: { key: "ENQUIRY_SUBMITTED" } });
    const record = await getEnquiry(ctx, items[0]!.id);
    expect(record).toMatchObject({ locale: "bn", theme: "Royal", categories: ["Catering", "Decoration"], message: "Evening event" });
    expect(record!.dishes).toHaveLength(2);

    const booking = await Booking.findOne().lean();
    expect(booking).toMatchObject({ enquiryNumber: number, status: "ENQUIRY_SUBMITTED", guestCount: 350, bookingNumber: expect.stringMatching(/^SD-BK-\d{4}-\d{4}$/) });
    expect(await StatusHistory.find().lean()).toMatchObject([{ from: "DRAFT", to: "ENQUIRY_SUBMITTED", actorRole: "customer" }]);
    expect(await Customer.countDocuments({ phone: "+919830011111" })).toBe(1);
    expect(await Notification.countDocuments({ link: `/admin/enquiries/${items[0]!.id}` })).toBe(1);
    expect(outbox.map((m) => m.to)).toContain("owner@example.com");
  });

  it("answers a repeated send with the first number, also when both arrive together", async () => {
    const key = randomUUID();
    const first = await send({ key });
    expect(await send({ key })).toBe(first);
    const pair = randomUUID();
    const [a, b] = await Promise.all([send({ key: pair, phone: "9830033333" }), send({ key: pair, phone: "9830033333" })]);
    expect(a).toBe(b);
    expect(await Enquiry.countDocuments()).toBe(2);
    expect(await Booking.countDocuments()).toBe(2);
  });

  it("keeps one customer for one phone number", async () => {
    await send();
    await send();
    expect(await Enquiry.countDocuments()).toBe(2);
    expect(await Customer.countDocuments()).toBe(1);
  });

  it("refuses unknown choices and saves nothing", async () => {
    await expect(send({ eventType: "coronation" })).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(send({ services: ["fireworks"] })).rejects.toMatchObject({ code: "VALIDATION" });
    expect([await Enquiry.countDocuments(), await Booking.countDocuments(), await Customer.countDocuments()]).toEqual([0, 0, 0]);
  });

  it("refuses robots, past dates and missing answers", () => {
    const problem = (over: object) => quickQuoteForm.safeParse(quote(over)).error?.issues[0]?.path[0];
    expect(problem({ website: "https://spam.example" })).toBe("website");
    expect(problem({ elapsedMs: 300 })).toBe("elapsedMs");
    expect(problem({ date: "2020-01-01" })).toBe("date");
    expect(problem({ services: [] })).toBe("services");
    expect(problem({ guests: "0" })).toBe("guests");
    expect(problem({ phone: "12345" })).toBe("phone");
    expect(problem({ date: "" })).toBeUndefined();
  });

  it("cannot be read from another business", async () => {
    await send();
    const id = (await Enquiry.findOne().lean())!._id.toHexString();
    expect(await getEnquiry(other, id)).toBeNull();
    expect((await listEnquiries(other, 1)).total).toBe(0);
  });
});

describe("contact messages (PUB-11, SEC-12)", () => {
  it("keeps the message once, without the address of the sender, and tells the owner", async () => {
    const key = randomUUID();
    const values = contactForm.parse(contact({ key, message: "<b>Hello</b> there" }));
    await submitContactMessage(ctx, values, "203.0.113.7");
    await submitContactMessage(ctx, values, "203.0.113.7");
    const rows = await ContactMessage.find().lean();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.message).not.toContain("<b>");
    expect(JSON.stringify(rows)).not.toContain("203.0.113.7");
    expect((await listContactMessages(ctx, 1)).items[0]).toMatchObject({ name: "Rahul", status: "new" });
    expect(await Notification.countDocuments({ link: "/admin/enquiries?view=messages" })).toBe(1);
  });

  it("forgets a person: the request stays, the name, phone, email and message go", async () => {
    await send();
    await submitContactMessage(ctx, contactForm.parse(contact({ phone: "9830011111" })), null);
    const customer = await Customer.findOne().lean();
    await forgetEnquirer(ctx, customer!._id);
    const row = await Enquiry.findOne().lean();
    expect(row).toMatchObject({ contact: { name: "Deleted customer", phone: null, email: null }, request: { message: null, guestCount: 350 } });
    expect(await ContactMessage.countDocuments()).toBe(0);
  });
});

describe("gallery (GAL-01 to GAL-04)", () => {
  const photo = async (hash: string, over: object = {}) => {
    const asset = await storePicture(
      { ...owner, ownerKind: "business", ownerId: ctx.businessId },
      await sharp({ create: { width: 40, height: 30, channels: 3, background: "#123D32" } }).png().toBuffer(),
      { name: "photo.png" },
    );
    const id = await createGalleryItem(owner, { kind: "image", source: "upload", mediaAssetId: asset._id, contentHash: hash, ...over });
    return id.toHexString();
  };

  it("publishes only with the owner's statement, and records who made it", async () => {
    const a = await photo("a");
    expect(await listPublicGallery(ctx)).toEqual([]);
    expect(publishItems.safeParse({ ids: [a] }).success).toBe(false);
    expect(await publishGalleryItems(owner, [a])).toBe(1);
    expect(await GalleryItem.findById(a).lean()).toMatchObject({ status: "published", consent: true, realEventConfirmedBy: owner.userId });
    expect((await listPublicGallery(ctx)).map((i) => i.id)).toEqual([a]);
    expect(await listPublicGallery(other)).toEqual([]);
    await unpublishGalleryItems(owner, [a]);
    expect(await listPublicGallery(ctx)).toEqual([]);
  });

  it("tags in bulk, filters, orders and archives", async () => {
    const [a, b] = [await photo("a"), await photo("b")];
    const tags = await tagsFromSlugs(ctx, { eventType: "wedding", categories: ["catering"] });
    await tagGalleryItems(owner, bulkTags.parse({ ids: [a], eventTypeId: tags.eventTypeId!.toHexString(), addCategoryId: tags.categoryIds![0]!.toHexString(), themeId: "", budgetRange: "3-5l", guestRange: "", featured: "yes" }));
    await publishGalleryItems(owner, [a, b]);
    const ids = async (filter = {}) => (await listPublicGallery(ctx, filter)).map((i) => i.id);
    expect(await ids()).toEqual([b, a]); // the newest is first
    expect(await ids({ eventType: "wedding", category: "catering", budget: "3-5l", featured: true })).toEqual([a]);
    expect(await ids({ eventType: "birthday" })).toEqual([]);
    await moveGalleryItem(owner, a, "up");
    expect(await ids()).toEqual([a, b]);
    await archiveGalleryItems(owner, [a]);
    expect(await ids()).toEqual([b]);
    expect(await GalleryItem.countDocuments()).toBe(2); // archived, not deleted
  });

  it("cannot be changed from another business", async () => {
    const a = await photo("a");
    const stranger = { ...other, userId: new Types.ObjectId() };
    expect(await publishGalleryItems(stranger, [a])).toBe(0);
    await expect(archiveGalleryItems(stranger, [a])).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("never publishes a sample picture as a real event, and links YouTube by its id only", async () => {
    const sample = await photo("s", { isDemo: true });
    expect(await publishGalleryItems(owner, [sample])).toBe(0);
    await addYoutubeItem(owner, { address: "https://youtu.be/dQw4w9WgXcQ?t=3", titleEn: "Film", titleBn: "" } as never);
    expect(await GalleryItem.findOne({ kind: "youtube" }).lean()).toMatchObject({ youtubeId: "dQw4w9WgXcQ", status: "unpublished" });
  });
});

describe("testimonials and reviews (REV-03, REV-04)", () => {
  const values = (over: object = {}) =>
    testimonialForm.parse({ id: "", name: "S. Das", date: "2025-12-01", eventTypeId: "", text: "Good food.", locale: "en", permissionNote: "Phone call", permission: true, version: 0, ...over });

  it("needs the person's permission, and never shows a rating or the note", async () => {
    expect(testimonialForm.safeParse({ ...values(), permission: false }).success).toBe(false);
    const id = await saveTestimonial(owner, values());
    const shown = await listPublicReviews(ctx);
    expect(shown.items).toMatchObject([{ external: true, rating: null, name: "S. Das" }]);
    expect(JSON.stringify(shown)).not.toContain("Phone call");
    expect(shown.average).toBeNull();
    const { version } = (await getTestimonialForm(ctx, id))!;
    await setReviewShown(owner, { id, show: false, version });
    expect((await listPublicReviews(ctx)).items).toEqual([]);
  });

  it("shows an average only from three approved customer reviews", async () => {
    const add = (overall: number) =>
      Review.collection.insertOne({ businessId: ctx.businessId, source: "customer", status: "approved", displayName: "C", text: "ok", locale: "en", overall, photoAssetIds: [], perService: [], featured: false, archivedAt: null, version: 1, createdAt: new Date(), updatedAt: new Date() } as never);
    await add(5);
    await add(4);
    expect((await listPublicReviews(ctx)).average).toBeNull();
    await add(4);
    expect((await listPublicReviews(ctx)).average).toEqual({ value: 4.3, count: 3 });
  });

  it("does not let the owner rewrite a customer's review, or hide one with few stars without a reason", async () => {
    const { insertedId } = await Review.collection.insertOne({ businessId: ctx.businessId, source: "customer", status: "approved", displayName: "C", text: "Late food", locale: "en", overall: 2, featured: false, archivedAt: null, version: 1, createdAt: new Date(), updatedAt: new Date() } as never);
    const id = insertedId.toHexString();
    await expect(saveTestimonial(owner, values({ id, version: 1 }))).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(setReviewShown(owner, { id, show: false, version: 1 })).rejects.toMatchObject({ code: "VALIDATION" });
    await setReviewFeatured(owner, { id, featured: true, version: 1 });
    expect(await Review.findById(id).lean()).toMatchObject({ text: "Late food", status: "approved", featured: true });
  });
});

describe("website texts and themes (PUB-02, PUB-13, PUB-07)", () => {
  it("shows policy drafts as drafts until the owner confirms them, in both languages", async () => {
    expect(await countDraftPolicies(ctx)).toBe(POLICY_KEYS.length);
    for (const key of POLICY_KEYS) {
      const block = await getPublicBlock(ctx, key);
      expect(block.reviewed).toBe(false);
      expect(block.items.length).toBeGreaterThan(2);
      for (const item of block.items) expect(item.text.bn, key).toMatch(/[\u0980-\u09ff]/);
    }
    const key = POLICY_KEYS[0]!;
    const { values } = await getBlockForm(ctx, key);
    await saveContentBlock(owner, contentBlock.parse({ ...values, reviewed: true }));
    expect((await getPublicBlock(ctx, key)).reviewed).toBe(true);
    expect(await countDraftPolicies(ctx)).toBe(POLICY_KEYS.length - 1);
  });

  it("refuses to overwrite someone else's newer text", async () => {
    const key = BLOCK_KEYS.find((k) => k === "about")!;
    const { values } = await getBlockForm(ctx, key);
    await saveContentBlock(owner, contentBlock.parse({ ...values, textEn: "First" }));
    await expect(saveContentBlock(owner, contentBlock.parse({ ...values, textEn: "Second" }))).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await getPublicBlock(ctx, key)).text).toEqual({ en: "First", bn: "First" });
  });

  it("has the six collections in Bengali too, and seeding again changes nothing", async () => {
    const themes = await listPublicThemes(ctx);
    expect(themes).toHaveLength(6);
    for (const t of themes) expect(t.name.bn, t.slug).toMatch(/[\u0980-\u09ff]/);
    await Theme.updateOne({ slug: "royal" }, { $set: { "name.en": "Royal evening" } });
    expect(await ensureThemes(ctx)).toBe(0);
    expect((await Theme.findOne({ slug: "royal" }).lean())!.name!.en).toBe("Royal evening");
    await Theme.updateOne({ slug: "royal" }, { $set: { "name.en": "Royal" } });
  });
});
