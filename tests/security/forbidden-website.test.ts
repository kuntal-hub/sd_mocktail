import { randomUUID } from "node:crypto";
import { Types } from "mongoose";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { Result } from "@/core/result";
import type { BusinessContext } from "@/lib/db/scoped";
import * as content from "@/modules/content/actions";
import { POLICY_KEYS } from "@/modules/content/blocks";
import { getPublicBlock } from "@/modules/content/queries";
import * as enquiries from "@/modules/enquiries/actions";
import { ContactMessage, Enquiry } from "@/modules/enquiries/model";
import * as gallery from "@/modules/gallery/actions";
import { GalleryItem } from "@/modules/gallery/model";
import { listPublicGallery } from "@/modules/gallery/queries";
import * as reviews from "@/modules/reviews/actions";
import { Review } from "@/modules/reviews/model";
import { listPublicReviews } from "@/modules/reviews/queries";
import * as themes from "@/modules/themes/actions";
import { listPublicThemes } from "@/modules/themes/queries";
import { runSeedSteps } from "../../scripts/lib/seed-steps";
import { clearAccounts, headersFor, registerCustomer, registerVendor, setupBusiness } from "../setup/auth";
import { forbiddenIn } from "../setup/forbidden";

/** SEC-01 to SEC-03 for the website modules: who may change it, and what visitors receive. */
const request = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({ headers: async () => request.headers, cookies: async () => ({ set: () => {}, toString: () => request.headers.get("cookie") ?? "" }) }));
vi.mock("next/cache", () => ({ refresh: () => {}, updateTag: () => {}, cacheLife: () => {}, cacheTag: () => {} }));
vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);

let ctx: BusinessContext;
let photo: string;
beforeAll(async () => {
  ctx = await setupBusiness();
  await clearAccounts();
  await runSeedSteps(ctx);
  const item = { businessId: ctx.businessId, kind: "youtube", source: "link", youtubeId: "dQw4w9WgXcQ", categoryIds: [], order: 0, featured: true, archivedAt: null, version: 1, createdAt: new Date(), updatedAt: new Date() };
  const shown = await GalleryItem.collection.insertOne({ ...item, status: "published", isDemo: false, consent: true, consentNote: "PLANTED-consent", eventDate: "2026-02-14", bookingId: new Types.ObjectId() } as never);
  photo = shown.insertedId.toHexString();
  await GalleryItem.collection.insertOne({ ...item, status: "unpublished", isDemo: false, title: { en: "PLANTED-hidden", bn: "" } } as never);
  const review = { businessId: ctx.businessId, source: "external", locale: "en", featured: false, photoAssetIds: [], perService: [], archivedAt: null, version: 1, createdAt: new Date(), updatedAt: new Date() };
  await Review.collection.insertOne({ ...review, displayName: "A", text: "Good", status: "approved", external: { date: "2026-01-01", permissionNote: "PLANTED-permission" } } as never);
  await Review.collection.insertOne({ ...review, displayName: "B", text: "PLANTED-review", status: "hidden" } as never);
});

const planted = ["PLANTED"];
const code = (r: Result<unknown>) => (r.ok ? "done" : r.error.code);

/** Every exported action of the owner, with input that would work for the owner. */
const OWNER_ACTIONS: Record<string, () => Promise<Result<unknown>>> = {
  ...Object.fromEntries(
    Object.entries({ ...gallery, ...content, ...reviews, ...themes }).map(([name, action]) => [
      name,
      () => (action as (...args: unknown[]) => Promise<Result<unknown>>)(name.startsWith("add") ? photo : { ids: [photo], id: photo, consent: true, realEvent: true, version: 1 }, "up"),
    ]),
  ),
  setMessageStatusAction: () => enquiries.setMessageStatusAction({ id: photo, status: "read" }),
};

describe("only the owner changes the website", () => {
  it.each([
    ["a visitor", async () => new Headers(), "UNAUTHENTICATED"],
    ["a customer", async () => headersFor((await registerCustomer(ctx)).email), "NOT_FOUND"],
    ["a vendor", async () => headersFor((await registerVendor(ctx)).email), "NOT_FOUND"],
  ] as const)("%s is refused by every action", async (who, signIn, refusal) => {
    request.headers = await signIn();
    const names = Object.keys(OWNER_ACTIONS);
    expect(names.length).toBeGreaterThan(14);
    const results: Record<string, string> = {};
    for (const name of names) results[name] = code(await OWNER_ACTIONS[name]!());
    // Writing a review is the customer's own action: they get as far as the check of the empty form.
    const mine = who === "a customer" ? "VALIDATION" : refusal;
    expect(results).toEqual(Object.fromEntries(names.map((name) => [name, name === "submitReviewAction" ? mine : refusal])));
    expect(await GalleryItem.findById(photo).lean()).toMatchObject({ status: "published", version: 1 });
  });
});

describe("what visitors receive", () => {
  it("has no private field, note, event date or unpublished item", async () => {
    const received = {
      gallery: await listPublicGallery(ctx),
      reviews: await listPublicReviews(ctx),
      themes: await listPublicThemes(ctx),
      policies: await Promise.all(POLICY_KEYS.map((key) => getPublicBlock(ctx, key))),
    };
    expect(received.gallery).toHaveLength(1);
    expect(received.reviews.items).toHaveLength(1);
    expect(forbiddenIn(received, { planted })).toEqual([]);
    const text = JSON.stringify(received);
    for (const name of ["consentNote", "eventDate", "bookingId", "permissionNote", "businessId", "createdBy", "realEventConfirmedBy"]) expect(text, name).not.toContain(name);
    expect(text).not.toContain("2026-02-14");
  });
});

describe("the public forms (PUB-20)", () => {
  const form = (over: object = {}) => ({ name: "Rahul", phone: "9830022222", email: "", message: "Hello", locale: "en", website: "", elapsedMs: 9000, key: randomUUID(), ...over });
  const from = (ip: string) => (request.headers = new Headers({ "x-forwarded-for": ip }));

  it("refuse robots without saving, and tell them nothing about others", async () => {
    from("198.51.100.1");
    expect(code(await enquiries.submitContactMessageAction(form({ website: "x" })))).toBe("VALIDATION");
    expect(code(await enquiries.submitContactMessageAction(form({ elapsedMs: 10 })))).toBe("VALIDATION");
    expect(code(await enquiries.submitQuickQuoteAction({ $where: "1" }))).toBe("VALIDATION");
    expect(await ContactMessage.countDocuments()).toBe(0);
    expect(await Enquiry.countDocuments()).toBe(0);
  });

  it("stop after five messages an hour from one address, and from one phone number", async () => {
    from("198.51.100.2");
    const sent: string[] = [];
    for (let i = 0; i < 6; i++) sent.push(code(await enquiries.submitContactMessageAction(form({ phone: `983004444${i}` }))));
    expect(sent).toEqual(["done", "done", "done", "done", "done", "RATE_LIMITED"]);
    const samePhone: string[] = [];
    for (let i = 0; i < 6; i++) {
      from(`198.51.101.${i + 1}`);
      samePhone.push(code(await enquiries.submitContactMessageAction(form({ phone: "9830055555" }))));
    }
    expect(samePhone.at(-1)).toBe("RATE_LIMITED");
    expect(samePhone.slice(0, 5)).toEqual(Array(5).fill("done"));
  });
});
