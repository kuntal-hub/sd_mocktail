import { Types } from "mongoose";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { BusinessContext } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { EmailLog, Notification, NotificationTemplate } from "@/modules/notifications/model";
import { listNotifications, unreadCount } from "@/modules/notifications/queries";
import { templateForm } from "@/modules/notifications/schema";
import {
  markNotificationsRead,
  notify,
  resendEmail,
  saveTemplate,
  sendQueuedEmails,
} from "@/modules/notifications/service";
import { User } from "@/modules/users/model";
import { clearAccounts, mailAccount, outbox, registerCustomer, registerVendor, setupBusiness } from "../setup/auth";

vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);

let ctx: BusinessContext;
let owner: BusinessContext & { userId: Types.ObjectId; locale: "en" };
const OWNER_EMAIL = "owner@example.com";

beforeAll(async () => {
  ctx = await setupBusiness();
  await Promise.all([Notification.init(), NotificationTemplate.init()]);
});

beforeEach(async () => {
  const [row] = await User.create([
    { businessId: ctx.businessId, name: "Owner", email: OWNER_EMAIL, emailVerified: true, role: "owner", locale: "en" },
  ]);
  owner = { ...ctx, userId: row!._id, locale: "en" };
});

afterEach(async () => {
  await clearAccounts();
  await Notification.collection.deleteMany({});
  await NotificationTemplate.collection.deleteMany({});
});

const mailTo = (email: string) => outbox.filter((m) => m.to === email);

describe("new accounts tell the owner", () => {
  it("emails about a vendor, who waits for a decision, but only lists a customer", async () => {
    await registerCustomer(ctx);
    expect(mailTo(OWNER_EMAIL)).toHaveLength(0);
    await registerVendor(ctx);
    expect(mailTo(OWNER_EMAIL)).toHaveLength(1);
    expect(mailTo(OWNER_EMAIL)[0]!.text).toContain("/admin/vendors/");

    const { items, unread } = await listNotifications(owner, 1);
    expect(items.map((i) => i.title)).toEqual(["New vendor to approve: Test Flowers", "New customer: Test Customer"]);
    expect(unread).toBe(2);
  });
});

describe("notify", () => {
  it("leaves nothing behind when the change it reports is rolled back", async () => {
    await expect(
      withTransaction(async () => {
        await notify(ctx, "newVendor", { to: "owner", params: { business: "B", name: "N" }, link: "/admin" });
        throw new Error("rolled back");
      }),
    ).rejects.toThrow("rolled back");
    expect(await Notification.countDocuments({})).toBe(0);
    expect(await EmailLog.countDocuments({ type: "newVendor" })).toBe(0);
  });

  it("refuses to send a message to someone in another role", async () => {
    const customer = await registerCustomer(ctx);
    const ids = await notify(ctx, "vendorApproved", { to: customer.userId, params: { business: "B" }, link: "/vendor" });
    expect(ids).toEqual([]);
    expect(await Notification.countDocuments({ recipientUserId: customer.userId })).toBe(0);
  });

  it("writes in the reader's language", async () => {
    const vendor = await registerVendor(ctx);
    await User.updateOne({ _id: vendor.userId }, { $set: { locale: "bn" } });
    await sendQueuedEmails(
      ctx,
      await notify(ctx, "vendorApproved", { to: vendor.userId, params: { business: "ফুলের দোকান" }, link: "/vendor" }),
    );
    const mail = mailTo(vendor.email).at(-1)!;
    expect(mail.subject).toBe("ভেন্ডর হিসেবে আপনার রেজিস্ট্রেশন মঞ্জুর হয়েছে");
    expect(mail.text).toContain("ফুলের দোকান");
    expect(mail.text).toContain("/bn/vendor");
  });
});

describe("the owner's choices", () => {
  const wording = {
    type: "newCustomer",
    inApp: true,
    email: true,
    titleEn: "Hello {name}",
    titleBn: "",
    bodyEn: "",
    bodyBn: "",
  };

  it("uses the owner's wording and channels", async () => {
    await saveTemplate(owner, templateForm.parse(wording));
    await registerCustomer(ctx);
    expect(mailTo(OWNER_EMAIL)[0]!.subject).toBe("Hello Test Customer");
    await saveTemplate(owner, templateForm.parse({ ...wording, inApp: false, email: false }));
    outbox.length = 0;
    await registerCustomer(ctx);
    expect(mailTo(OWNER_EMAIL)).toHaveLength(0);
    expect(await unreadCount(owner)).toBe(1);
  });

  it("rejects words this message does not have", () => {
    const result = templateForm.safeParse({ ...wording, bodyEn: "{password}" });
    expect(result.error?.issues[0]?.path).toEqual(["bodyEn"]);
  });
});

describe("reading and resending", () => {
  it("marks only the person's own notifications as read", async () => {
    await registerCustomer(ctx);
    const row = (await Notification.findOne({}).lean())!;
    await markNotificationsRead({ ...ctx, userId: new Types.ObjectId() }, row._id);
    await markNotificationsRead({ ...ctx, userId: new Types.ObjectId() }, "all");
    expect(await unreadCount(owner)).toBe(1);
    await markNotificationsRead(owner, row._id);
    expect(await unreadCount(owner)).toBe(0);
  });

  it("sends a notification email again, but never an email with a code", async () => {
    const vendor = await registerVendor(ctx);
    const sent = (await EmailLog.findOne({ type: "newVendor" }).lean())!;
    outbox.length = 0;
    expect(await resendEmail(owner, sent._id)).toBe("sent");
    expect(mailTo(OWNER_EMAIL)).toHaveLength(1);
    const code = (await EmailLog.findOne({ to: vendor.email }).lean())!;
    await expect(resendEmail(owner, code._id)).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
  });

  it("never calls an email sent when no mail account is set up (§0.4)", async () => {
    mailAccount.name = "console";
    try {
      await registerVendor(ctx);
    } finally {
      mailAccount.name = "smtp";
    }
    expect(await EmailLog.distinct("status", {})).toEqual(["logged"]);
  });
});
