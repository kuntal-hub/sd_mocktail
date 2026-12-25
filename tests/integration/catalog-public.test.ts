import { Types } from "mongoose";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { SERVICE_KEYS } from "@/core/service-types";
import type { BusinessContext } from "@/lib/db/scoped";
import { ADD_ON_KINDS } from "@/modules/catalog/constants";
import { EventType, Service, ServiceCategory } from "@/modules/catalog/model";
import {
  getPublicService,
  listEventTypes,
  listPublicCategories,
  listPublicServices,
  type PublicServiceFilter,
} from "@/modules/catalog/queries";
import { seedCatalog } from "@/modules/catalog/service";
import { MediaAsset } from "@/modules/media/model";
import { runSeedSteps } from "../../scripts/lib/seed-steps";
import { forbiddenIn } from "../setup/forbidden";

const ctx: BusinessContext = { businessId: new Types.ObjectId() };
const other: BusinessContext = { businessId: new Types.ObjectId() };
const models = [ServiceCategory, Service, EventType, MediaAsset];

beforeAll(async () => {
  await Promise.all(models.map((m) => m.init()));
});
beforeEach(async () => {
  await Promise.all(models.map((m) => m.collection.deleteMany({})));
  await seedCatalog(ctx);
});

const setService = (slug: string, set: object) => Service.collection.updateOne({ slug }, { $set: set });

describe("starting data (SRV-01, SRV-03, PKG-01)", () => {
  it("has the 12 categories under the keys vendors already use, in the client's order", async () => {
    const categories = await listPublicCategories(ctx);
    expect(categories.map((c) => c.slug)).toEqual([...SERVICE_KEYS]);
    expect(categories.map((c) => c.illustrationKey)).toEqual([...SERVICE_KEYS]);
    expect(categories[0]).toMatchObject({ name: { en: "Catering", bn: "ক্যাটারিং" }, imageUrl: null, subcategories: [] });
    for (const c of categories) for (const text of [c.name, c.summary]) expect(text.bn, c.slug).toMatch(/[\u0980-\u09ff]/);
  });

  it("has the 6 event types and every add-on service, all without a price", async () => {
    const types = await listEventTypes(ctx);
    expect(types.map((e) => e.slug)).toEqual(["wedding", "reception", "birthday", "engagement", "annaprashan", "corporate"]);
    expect(types.every((e) => e.illustrationKey === e.slug)).toBe(true);
    const services = await listPublicServices(ctx);
    expect(new Set(services.map((s) => s.addOnKind))).toEqual(new Set(ADD_ON_KINDS));
    expect(services.every((s) => s.fromPrice.status === "ON_REQUEST")).toBe(true);
    expect(await Service.countDocuments({ publicFromPricePaise: { $ne: null } })).toBe(0);
  });

  it("adds nothing the second time and keeps what the owner changed or archived", async () => {
    await ServiceCategory.collection.updateOne({ slug: "catering" }, { $set: { "name.en": "Our food" } });
    await setService("mandap", { status: "archived", archivedAt: new Date() });
    expect(await seedCatalog(ctx)).toBe(0);
    await runSeedSteps(ctx);
    expect((await listPublicCategories(ctx))[0]!.name.en).toBe("Our food");
    expect((await listPublicServices(ctx)).map((s) => s.slug)).not.toContain("mandap");
  });
});

describe("public catalogue", () => {
  it("filters by category, subcategory, words in both languages, featured and popular", async () => {
    const slugs = async (filter: PublicServiceFilter) => (await listPublicServices(ctx, filter)).map((s) => s.slug);
    const decoration = await ServiceCategory.findOne({ slug: "decoration" }).lean();
    const [sub] = await ServiceCategory.create([
      { ...ctx, parentId: decoration!._id, slug: "stage", name: { en: "Stages", bn: "মঞ্চ" } },
    ]);
    await setService("stage-decoration", { subcategoryId: sub!._id, featured: true });
    await setService("mandap", { popular: true });
    expect(await slugs({ categorySlug: "decoration" })).toEqual(["stage-decoration", "entrance-decoration", "mandap"]);
    expect(await slugs({ categorySlug: "stage" })).toEqual(["stage-decoration"]);
    expect(await slugs({ q: "  STAGE decor" })).toEqual(["stage-decoration"]);
    expect(await slugs({ q: "ছাদনাতলা" })).toEqual(["mandap"]);
    expect(await slugs({ q: "nothing like this" })).toEqual([]);
    expect(await slugs({ featured: true })).toEqual(["stage-decoration"]);
    expect(await slugs({ popular: true })).toEqual(["mandap"]);
    expect((await listPublicCategories(ctx)).find((c) => c.slug === "decoration")!.subcategories).toHaveLength(1);
  });

  it("finds one service only under its own category", async () => {
    expect(await getPublicService(ctx, "decoration", "mandap")).toMatchObject({
      slug: "mandap",
      name: { bn: "ছাদনাতলা" },
      zones: [],
      prices: [],
    });
    expect(await getPublicService(ctx, "catering", "mandap")).toBeNull();
  });

  it("hides drafts, archived services, inactive categories with their services, and other businesses", async () => {
    await setService("mandap", { status: "draft" });
    await setService("stage-decoration", { status: "archived" });
    await ServiceCategory.collection.updateOne({ slug: "custom" }, { $set: { active: false } });
    expect((await listPublicServices(ctx)).map((s) => s.slug)).toEqual(["extra-counters", "entrance-decoration"]);
    expect(await getPublicService(ctx, "custom", "return-gifts")).toBeNull();
    expect(await listPublicCategories(other)).toEqual([]);
    expect(await listPublicServices(other)).toEqual([]);
    expect(await listEventTypes(other)).toEqual([]);
  });

  it("falls back to English and gives a picture's address only for a ready public file", async () => {
    const asset = (key: string, status: "ready" | "pending") => ({
      ...ctx,
      provider: "local" as const,
      key,
      contentType: "image/png",
      bytes: 1,
      name: "x",
      visibility: "public" as const,
      ownerKind: "business" as const,
      ownerId: ctx.businessId,
      purpose: "logo" as const,
      status,
    });
    const [ready] = await MediaAsset.create([asset("ready.png", "ready")]);
    const [pending] = await MediaAsset.create([asset("pending.png", "pending")]);
    await setService("mandap", { "name.bn": "", imageAssetIds: [pending!._id, ready!._id] });
    const service = (await getPublicService(ctx, "decoration", "mandap"))!;
    expect(service.name.bn).toBe("Mandap");
    expect(service.imageUrls).toHaveLength(1);
    expect(service.imageUrl).toContain("ready.png");
  });

  it("gives visitors nothing private (SEC-03)", async () => {
    const received = [
      await listPublicCategories(ctx),
      await listPublicServices(ctx),
      await getPublicService(ctx, "decoration", "mandap"),
      await listEventTypes(ctx),
    ];
    expect(forbiddenIn(received)).toEqual([]);
    expect(JSON.stringify(received)).not.toMatch(/fulfilment|businessId|version/);
  });
});
