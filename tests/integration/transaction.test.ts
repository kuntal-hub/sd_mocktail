import { Schema, Types } from "mongoose";
import { beforeAll, describe, expect, it } from "vitest";
import { type AppendOnlyBaseFields, basePlugin, type BaseFields } from "@/lib/db/base-plugin";
import { defineModel } from "@/lib/db/model";
import { withTransaction } from "@/lib/db/transaction";

/** Two throwaway collections standing in for, e.g., bookings and statusHistory. */
const orderSchema = new Schema({ label: { type: String, required: true } }, { collection: "txOrders" });
orderSchema.plugin(basePlugin);
const Order = defineModel<BaseFields & { label: string }>("TxOrder", orderSchema);

const historySchema = new Schema({ note: { type: String, required: true } }, { collection: "txHistory" });
historySchema.plugin(basePlugin, { appendOnly: true });
const History = defineModel<AppendOnlyBaseFields & { note: string }>("TxHistory", historySchema);

const businessId = new Types.ObjectId();

beforeAll(async () => {
  // Collections must exist before the first transaction writes to them in some server versions.
  await Order.createCollection();
  await History.createCollection();
});

describe("withTransaction (ARCH-06) on a memory replica set", () => {
  it("commits writes to two collections together", async () => {
    const id = await withTransaction(async () => {
      const [order] = await Order.create([{ businessId, label: "commit" }]);
      await History.create([{ businessId, note: "created" }]);
      return order!._id;
    });
    expect(await Order.exists({ _id: id })).toBeTruthy();
    expect(await History.countDocuments({ note: "created" })).toBe(1);
  });

  it("rolls back both collections when anything fails", async () => {
    await expect(
      withTransaction(async () => {
        await Order.create([{ businessId, label: "rollback" }]);
        await History.create([{ businessId, note: "should vanish" }]);
        throw new Error("payment provider said no");
      }),
    ).rejects.toThrow("payment provider said no");
    expect(await Order.countDocuments({ label: "rollback" })).toBe(0);
    expect(await History.countDocuments({ note: "should vanish" })).toBe(0);
  });

  it("joins queries automatically and hides uncommitted writes from outside", async () => {
    let seenInside = 0;
    let seenOutside = -1;
    await withTransaction(async () => {
      await Order.create([{ businessId, label: "isolated" }]);
      seenInside = await Order.countDocuments({ label: "isolated" });
      // A read on a separate session does not see the uncommitted write.
      const outside = await Order.db.startSession();
      try {
        seenOutside = await Order.countDocuments({ label: "isolated" }).session(outside);
      } finally {
        await outside.endSession();
      }
    });
    expect(seenInside).toBe(1);
    expect(seenOutside).toBe(0);
    expect(await Order.countDocuments({ label: "isolated" })).toBe(1);
  });

  it("refuses updates to append-only collections", async () => {
    await History.create([{ businessId, note: "fixed" }]);
    await expect(History.updateOne({ note: "fixed" }, { $set: { note: "edited" } })).rejects.toThrow(
      /append-only/,
    );
    await expect(History.deleteOne({ note: "fixed" })).rejects.toThrow(/append-only/);
  });

  it("rejects fields that are not in the schema", async () => {
    // Deliberately wrong shape: the type system would stop this, so cast to prove the schema does too.
    const bad = { businessId, label: "x", surprise: true } as unknown as { label: string };
    await expect(Order.create([bad])).rejects.toThrow();
  });
});
