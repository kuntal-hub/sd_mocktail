import { Schema, Types } from "mongoose";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { AppError } from "@/core/errors";
import { basePlugin, type BaseFields } from "@/lib/db/base-plugin";
import { defineModel } from "@/lib/db/model";
import { scoped } from "@/lib/db/scoped";
import { updateVersioned } from "@/lib/db/versioned";

interface Item extends BaseFields {
  name: string;
}
const itemSchema = new Schema<Item>({ name: { type: String, required: true } }, { collection: "scopedItems" });
itemSchema.plugin(basePlugin);
itemSchema.index({ businessId: 1, name: 1 });
const ScopedItem = defineModel<Item>("ScopedItem", itemSchema);

const a = { businessId: new Types.ObjectId() };
const b = { businessId: new Types.ObjectId() };

beforeAll(async () => {
  await ScopedItem.create([
    { businessId: a.businessId, name: "a-live" },
    { businessId: a.businessId, name: "a-archived", archivedAt: new Date() },
    { businessId: a.businessId, name: "a-demo", isDemo: true },
    { businessId: b.businessId, name: "b-live" },
  ]);
});

afterEach(() => {
  process.env.APP_ENV = "test";
});

describe("scoped() (FUT-02, D-024)", () => {
  it("only returns the business's own records and hides archived ones", async () => {
    const names = (await scoped(ScopedItem, a).find()).map((d) => d.name).sort();
    expect(names).toEqual(["a-demo", "a-live"]);
    const withArchive = await scoped(ScopedItem, a, { includeArchived: true }).find();
    expect(withArchive).toHaveLength(3);
  });

  it("returns nothing for another business's id (SEC-02)", async () => {
    const bItem = await ScopedItem.findOne({ name: "b-live" }).lean();
    expect(await scoped(ScopedItem, a).findById(bItem!._id)).toBeNull();
  });

  it("hides demo data in production", async () => {
    process.env.APP_ENV = "production";
    const names = (await scoped(ScopedItem, a).find()).map((d) => d.name);
    expect(names).toEqual(["a-live"]);
  });
});

describe("updateVersioned (IMP-15, ERR-14)", () => {
  it("updates when the version matches and bumps it", async () => {
    const doc = await ScopedItem.findOne({ name: "a-live" }).lean();
    const updated = await updateVersioned(ScopedItem, a, doc!._id, doc!.version, {
      $set: { name: "a-renamed" },
    });
    expect(updated.name).toBe("a-renamed");
    expect(updated.version).toBe(doc!.version + 1);
  });

  it("reports CONFLICT when someone else saved first", async () => {
    const doc = await ScopedItem.findOne({ name: "a-renamed" }).lean();
    await updateVersioned(ScopedItem, a, doc!._id, doc!.version, { $set: { name: "first" } });
    const err = await updateVersioned(ScopedItem, a, doc!._id, doc!.version, {
      $set: { name: "second" },
    }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AppError);
    expect((err as AppError).code).toBe("CONFLICT");
    expect((await ScopedItem.findById(doc!._id).lean())!.name).toBe("first");
  });

  it("reports NOT_FOUND for another business's record", async () => {
    const bItem = await ScopedItem.findOne({ name: "b-live" }).lean();
    const err = await updateVersioned(ScopedItem, a, bItem!._id, 0, { $set: { name: "x" } }).catch(
      (e: unknown) => e,
    );
    expect((err as AppError).code).toBe("NOT_FOUND");
  });
});
