import { Types } from "mongoose";
import { beforeAll, describe, expect, it } from "vitest";
import { AppError } from "@/core/errors";
import { withTransaction } from "@/lib/db/transaction";
import { Business, Settings } from "@/modules/business/model";
import { getBusinessContext, resetBusinessContextCache } from "@/modules/business/queries";
import { ensureBusiness } from "@/modules/business/service";
import { AuditLog, IdempotencyKey } from "@/modules/system/model";
import { recordAudit, runIdempotent } from "@/modules/system/service";

const ctx = { businessId: new Types.ObjectId() };

beforeAll(async () => {
  for (const m of [Business, Settings, AuditLog, IdempotencyKey]) {
    await m.createCollection();
    await m.syncIndexes();
  }
});

describe("idempotency keys (IMP-15)", () => {
  it("runs once and replays the first result for a repeated submission", async () => {
    let runs = 0;
    const submit = () =>
      withTransaction(() =>
        runIdempotent(ctx, { scope: "enquiry.submit", key: "k-1" }, async () => {
          runs += 1;
          return "enquiry-123";
        }),
      );
    const first = await submit();
    const second = await submit();
    expect(first).toEqual({ resultRef: "enquiry-123", replayed: false });
    expect(second).toEqual({ resultRef: "enquiry-123", replayed: true });
    expect(runs).toBe(1);
  });

  it("releases the key when the submission fails, so the person can try again", async () => {
    await expect(
      withTransaction(() =>
        runIdempotent(ctx, { scope: "enquiry.submit", key: "k-2" }, async () => {
          throw new AppError("PRICE_CHANGED");
        }),
      ),
    ).rejects.toMatchObject({ code: "PRICE_CHANGED" });
    const retry = await withTransaction(() =>
      runIdempotent(ctx, { scope: "enquiry.submit", key: "k-2" }, async () => "enquiry-456"),
    );
    expect(retry).toEqual({ resultRef: "enquiry-456", replayed: false });
  });

  it("handles a double click: two concurrent submissions create one result", async () => {
    let runs = 0;
    const submit = () =>
      withTransaction(() =>
        runIdempotent(ctx, { scope: "payment.submit", key: "k-3" }, async () => {
          runs += 1;
          return "payment-1";
        }),
      ).catch((e: unknown) => e);
    const results = await Promise.all([submit(), submit()]);
    expect(runs).toBe(1);
    for (const r of results) {
      if (r instanceof AppError) expect(r.code).toBe("DUPLICATE");
      else expect(r).toMatchObject({ resultRef: "payment-1" });
    }
  });
});

describe("audit log (SEC-09)", () => {
  it("stores only changed fields, hashes the IP and cannot be edited", async () => {
    await recordAudit(
      ctx,
      {
        actorRole: "owner",
        category: "settings",
        action: "settings.update",
        entity: "settings",
        entityId: "s1",
        before: { minNoticeDays: 3, quotationValidityDays: 7 },
        after: { minNoticeDays: 5, quotationValidityDays: 7 },
        ip: "203.0.113.9",
        userAgent: "x".repeat(500),
      },
      { ipSalt: "salt" },
    );
    const log = await AuditLog.findOne({ action: "settings.update" }).lean();
    expect(log!.changes).toEqual([{ field: "minNoticeDays", from: 3, to: 5 }]);
    expect(log!.ipHash).toMatch(/^[a-f0-9]{32}$/);
    expect(log!.ipHash).not.toContain("203.0.113.9");
    expect(log!.userAgent).toHaveLength(200);
    await expect(AuditLog.updateOne({ _id: log!._id }, { $set: { action: "x" } })).rejects.toThrow(
      /append-only/,
    );
  });
});

describe("business seed (FUT-01)", () => {
  it("creates one business with settings and is safe to run twice", async () => {
    const first = await ensureBusiness();
    const second = await ensureBusiness();
    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(second.businessId.equals(first.businessId)).toBe(true);
    expect(await Business.countDocuments()).toBe(1);
    const settings = await Settings.findOne({ businessId: first.businessId }).lean();
    expect(settings!.tax?.enabled).toBe(false); // A-7: GST off until the owner turns it on
    const business = await Business.findById(first.businessId).lean();
    expect(business!.phone).toBeNull(); // no invented contact details
    resetBusinessContextCache();
    expect((await getBusinessContext()).businessId.equals(first.businessId)).toBe(true);
  });
});
