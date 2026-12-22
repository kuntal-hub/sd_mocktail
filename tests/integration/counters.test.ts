import { Schema, Types } from "mongoose";
import { beforeAll, describe, expect, it } from "vitest";
import { basePlugin, type BaseFields } from "@/lib/db/base-plugin";
import { defineModel } from "@/lib/db/model";
import { withTransaction } from "@/lib/db/transaction";
import { Counter } from "@/modules/system/model";
import { issueNumber } from "@/modules/system/service";

const numberedSchema = new Schema({ number: { type: String, required: true } }, { collection: "numbered" });
numberedSchema.plugin(basePlugin);
numberedSchema.index({ businessId: 1, number: 1 }, { unique: true });
const Numbered = defineModel<BaseFields & { number: string }>("Numbered", numberedSchema);

const ctx = { businessId: new Types.ObjectId() };
const other = { businessId: new Types.ObjectId() };
const jan2026 = new Date("2026-01-15T06:00:00Z");

beforeAll(async () => {
  await Counter.createCollection();
  await Counter.syncIndexes();
  await Numbered.createCollection();
  await Numbered.syncIndexes();
});

describe("readable number counters (ID-01, ID-02)", () => {
  it("issues sequential numbers in the documented format", async () => {
    const a = await issueNumber(ctx, "ENQ", jan2026);
    const b = await issueNumber(ctx, "ENQ", jan2026);
    expect(a.number).toBe("SD-ENQ-2026-0001");
    expect(b.number).toBe("SD-ENQ-2026-0002");
  });

  it("never gives the same number twice under concurrent requests", async () => {
    const results = await Promise.all(
      Array.from({ length: 25 }, () => issueNumber(ctx, "RC", jan2026)),
    );
    const seqs = results.map((r) => r.seq).sort((x, y) => x - y);
    expect(new Set(seqs).size).toBe(25);
    expect(seqs).toEqual(Array.from({ length: 25 }, (_, i) => i + 1));
  });

  it("stays unique when numbers are issued inside concurrent transactions", async () => {
    const numbers = await Promise.all(
      Array.from({ length: 8 }, (_, i) =>
        withTransaction(async () => {
          const n = await issueNumber(ctx, "BK", jan2026);
          await Numbered.create([{ businessId: ctx.businessId, number: n.number }]);
          return { n: n.number, i };
        }),
      ),
    );
    const unique = new Set(numbers.map((x) => x.n));
    expect(unique.size).toBe(8);
    expect(await Numbered.countDocuments({ number: /^SD-BK-2026-/ })).toBe(8);
  });

  it("does not consume a number when the transaction that took it fails", async () => {
    const before = await issueNumber(ctx, "QT", jan2026);
    await expect(
      withTransaction(async () => {
        await issueNumber(ctx, "QT", jan2026);
        throw new Error("save failed");
      }),
    ).rejects.toThrow("save failed");
    const after = await issueNumber(ctx, "QT", jan2026);
    expect(after.seq).toBe(before.seq + 1);
  });

  it("keeps separate sequences per kind, business and Kolkata year", async () => {
    expect((await issueNumber(other, "ENQ", jan2026)).number).toBe("SD-ENQ-2026-0001");
    expect((await issueNumber(ctx, "EX", jan2026)).number).toBe("SD-EX-2026-0001");
    // 31 Dec 2026 19:00 UTC is 1 Jan 2027 in Kolkata: a new year starts again at 0001.
    expect((await issueNumber(ctx, "ENQ", new Date("2026-12-31T19:00:00Z"))).number).toBe(
      "SD-ENQ-2027-0001",
    );
  });
});
