import { Types } from "mongoose";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as pollNotifications } from "@/app/api/poll/notifications/route";
import type { BusinessContext } from "@/lib/db/scoped";
import { getSiteBrand } from "@/modules/business/queries";
import { Business } from "@/modules/business/model";
import { Customer } from "@/modules/customers/model";
import { getCustomerProfile, getCustomerRecord } from "@/modules/customers/queries";
import { listNotifications } from "@/modules/notifications/queries";
import { User } from "@/modules/users/model";
import { Vendor } from "@/modules/vendors/model";
import { getVendorProfile, getVendorRecord, listVendorDocuments } from "@/modules/vendors/queries";
import { clearAccounts, headersFor, registerCustomer, registerVendor, setupBusiness } from "../setup/auth";
import { forbiddenIn, forbiddenInText } from "../setup/forbidden";

/**
 * SEC-03. Every later phase adds what its customers, vendors and visitors receive to "what each
 * person receives". Rendered pages are covered by e2e/security/forbidden.spec.ts.
 */
const request = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({ headers: async () => request.headers, cookies: async () => ({ set: () => {}, toString: () => request.headers.get("cookie") ?? "" }) }));
vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);

describe("the check itself", () => {
  const options = { planted: ["PLANTED-1"] };

  it("finds private names and planted values at any depth", () => {
    expect(forbiddenIn({ lines: [{ label: "Fish", internalCostPaise: 1 }], note: "x PLANTED-1" }, options)).toEqual([
      "lines[0].internalCostPaise",
      'note: "PLANTED-1"',
    ]);
    for (const key of ["vendorRatePaise", "marginPaise", "netProfitPaise", "commissions", "paidByPartnerId", "ownerNotes"]) {
      expect(forbiddenIn({ [key]: null }), key).toEqual([key]);
    }
  });

  it("finds them in page source, where quotes are escaped", () => {
    expect(forbiddenInText(String.raw`push([1,"{\"rows\":[{\"costPaise\":5}]}"])`)).toEqual(["costPaise"]);
    expect(forbiddenInText("<p>PLANTED-1</p>", options)).toEqual(['"PLANTED-1"']);
    expect(forbiddenInText('{"style":{"margin":0},"marginPaise":5}')).toEqual(["marginPaise"]);
  });

  it("leaves ordinary data alone and honours a named exception only", () => {
    expect(forbiddenIn({ profile: { sellingPaise: 5, at: new Date(), title: "Low cost" } }, options)).toEqual([]);
    expect(forbiddenIn({ agreedCostPaise: 1, costPaise: 1 }, { allow: ["agreedCostPaise"] })).toEqual(["costPaise"]);
  });
});

describe("what each person receives", () => {
  const planted = ["PLANTED-NOTE", "PLANTED-REASON", "planted-upi@bank"];
  let ctx: BusinessContext;
  beforeAll(async () => {
    ctx = await setupBusiness();
  });
  beforeEach(clearAccounts);

  it("a customer", async () => {
    const account = await registerCustomer(ctx);
    await Customer.collection.updateOne(
      { userId: account.userId },
      { $set: { ownerNotes: "PLANTED-NOTE", blockedReason: "PLANTED-REASON" } },
    );
    await User.collection.updateOne({ _id: account.userId }, { $set: { blockedReason: "PLANTED-REASON" } });
    const id = (await Customer.findOne({ userId: account.userId }).lean())!._id;
    request.headers = await headersFor(account.email);
    const received = {
      profile: await getCustomerProfile(ctx, id),
      notifications: await listNotifications({ ...ctx, userId: account.userId, locale: "en" }, 1),
      poll: await (await pollNotifications()).json(),
    };
    expect(forbiddenIn(received, { planted })).toEqual([]);
    expect(forbiddenIn(await getCustomerRecord(ctx, id.toHexString()), { planted }), "it was planted").not.toEqual([]);
  });

  it("a vendor", async () => {
    const account = await registerVendor(ctx);
    await Vendor.collection.updateOne({ userId: account.userId }, { $set: { ownerNotes: "PLANTED-NOTE" } });
    const id = (await Vendor.findOne({ userId: account.userId }).lean())!._id;
    request.headers = await headersFor(account.email);
    const received = {
      profile: await getVendorProfile(ctx, id),
      documents: await listVendorDocuments(ctx, id),
      notifications: await listNotifications({ ...ctx, userId: account.userId, locale: "en" }, 1),
      poll: await (await pollNotifications()).json(),
    };
    expect(forbiddenIn(received, { planted })).toEqual([]);
    expect(forbiddenIn(await getVendorRecord(ctx, id.toHexString()), { planted }), "it was planted").not.toEqual([]);
  });

  it("a visitor", async () => {
    await Business.collection.updateOne({ _id: new Types.ObjectId(ctx.businessId) }, { $set: { upiId: "planted-upi@bank" } });
    const brand = await getSiteBrand();
    expect(brand).not.toBeNull();
    expect(forbiddenIn(brand, { planted })).toEqual([]);
  });
});
