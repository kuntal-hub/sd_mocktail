import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Types } from "mongoose";
import type { ReactElement } from "react";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as openPhoto } from "@/app/api/photos/[assetId]/route";
import { PrintDesign } from "@/app/print/print-design";
import { DESIGN_LIMITS } from "@/core/designs";
import type { BusinessContext } from "@/lib/db/scoped";
import type { StorageProvider } from "@/lib/storage";
import { Customer } from "@/modules/customers/model";
import * as designActions from "@/modules/designs/actions";
import { SavedDesign } from "@/modules/designs/model";
import { getOwnDesign, listDesigns } from "@/modules/designs/queries";
import { MediaAsset } from "@/modules/media/model";
import { startUpload } from "@/modules/media/service";
import { startUploadAction } from "@/modules/media/actions";
import { revokeShareAction } from "@/modules/shares/actions";
import { ShareLink } from "@/modules/shares/model";
import { findShare, listShareLinks } from "@/modules/shares/queries";
import { createOwner, deleteCustomerAccount } from "@/modules/users/service";
import { clearAccounts, headersFor, registerCustomer, registerVendor, setupBusiness, setVendorStatus } from "../setup/auth";
import { forbiddenIn } from "../setup/forbidden";

/** SEC-01 to SEC-03, §14.3, §14.4: a card belongs to its customer and to those who hold its link. */
const state = vi.hoisted(() => ({ headers: new Headers(), storage: null as unknown }));
vi.mock("next/headers", () => ({
  headers: async () => state.headers,
  cookies: async () => ({ set: () => {}, toString: () => state.headers.get("cookie") ?? "" }),
}));
vi.mock("next/cache", () => ({ refresh: () => {} }));
vi.mock("next/server", async (original) => ({ ...(await original<object>()), connection: async () => {} }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<object>()),
  notFound: () => {
    throw new Error("the not-found page");
  },
}));
vi.mock("next-intl/server", async () => {
  const { loadMessages } = await import("@/lib/i18n/messages");
  const { createTranslator } = await import("next-intl");
  return {
    getMessages: async ({ locale }: { locale: "en" | "bn" }) => loadMessages(locale),
    getTranslations: async ({ locale, namespace }: { locale: "en" | "bn"; namespace: string }) =>
      createTranslator({ locale, namespace, messages: await loadMessages(locale) } as never),
  };
});
vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);
vi.mock("@/lib/storage", async (original) => ({ ...(await original<object>()), getStorage: () => state.storage }));

const OWNER = { name: "Owner", email: "owner@example.com", password: "owner password 1" };
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
const MODELS = [SavedDesign, ShareLink, MediaAsset];
const none = { en: "", bn: "" };
const id = new Types.ObjectId().toHexString();
const MENU = {
  id: "", version: 0, kind: "menu_card", template: "layers", colorSet: 0, language: "both",
  content: {
    title: { en: "Feast", bn: "ভোজ" }, names: { en: "Lakshmi", bn: "লক্ষ্মী" }, date: "2027-01-20", message: none,
    sections: [{ title: none, dishes: [{ en: "Rice", bn: "ভাত" }] }],
  },
};
const INVITATION = {
  id: "", version: 0, kind: "invitation", template: "mandap", colorSet: 1, language: "bn", photoId: "",
  content: {
    eventType: "wedding", title: { en: "Wedding", bn: "শুভ বিবাহ" }, names: { en: "", bn: "শ্রী" }, secondNames: { en: "", bn: "লক্ষ্মী" },
    message: none, date: "", time: "18:30", venue: none, address: none, hosts: none,
  },
};
/** Valid input for every action, so a refusal is about who asks and not about what was sent. */
const INPUT: Record<string, unknown> = {
  saveDesignAction: MENU,
  removeDesignAction: id,
  shareDesignAction: { id, days: 7 },
};
type Action = (input: unknown) => Promise<{ ok: boolean; data?: unknown; error?: { code: string; messageKey?: string } }>;
const actions = designActions as unknown as Record<string, Action>;

let ctx: BusinessContext;
let root: string;
let storage: StorageProvider;
beforeAll(async () => {
  ctx = await setupBusiness();
  await Promise.all(MODELS.map((m) => m.init()));
  root = await mkdtemp(path.join(tmpdir(), "sd-designs-"));
  const { createLocalProvider } = await import("@/lib/storage/local");
  storage = createLocalProvider({ root, secret: "s" });
  state.storage = storage;
});
afterAll(async () => rm(root, { recursive: true, force: true }));
beforeEach(async () => {
  await clearAccounts();
  for (const m of MODELS) await m.collection.deleteMany({});
  asVisitor();
});

const asVisitor = () => {
  state.headers = new Headers({ "x-forwarded-for": "203.0.113.9" });
};
const as = async (email: string, password?: string) => {
  state.headers = await headersFor(email, password);
};
async function customer() {
  const account = await registerCustomer(ctx);
  const row = (await Customer.findOne({ userId: account.userId }).lean())!;
  return { ...ctx, userId: account.userId, customerId: row._id, email: account.email };
}
type Self = Awaited<ReturnType<typeof customer>>;
async function upload(self: Self) {
  const { assetId } = await startUpload(
    { ...self, ownerKind: "customer", ownerId: self.customerId },
    { purpose: "design_photo", name: "us.jpg", type: "image/jpeg", size: JPEG.length },
  );
  const asset = (await MediaAsset.findById(assetId).lean())!;
  await storage.put(JPEG, { key: asset.key, contentType: "image/jpeg", visibility: "private" });
  return { assetId, key: asset.key };
}
const save = async (input: unknown) => {
  const result = await actions.saveDesignAction!(input);
  expect(result).toMatchObject({ ok: true });
  return result.data as string;
};
const share = async (design: string) => {
  const result = await actions.shareDesignAction!({ id: design, days: 7 });
  expect(result).toMatchObject({ ok: true });
  return (result.data as { url: string }).url.split("/r/")[1]!;
};
const photo = async (assetId: string, token?: string) => {
  const response = await openPhoto(new Request(`http://x/api/photos/${assetId}${token ? `?t=${token}` : ""}`), {
    params: Promise.resolve({ assetId }),
  });
  return response.status;
};
/** Whether the print page shows the card; it answers everyone else with the not-found page. */
const prints = async (kind: "menu_card" | "invitation", design: string, token?: string | string[]) => {
  const page = PrintDesign({ kind, id: design, token }) as Promise<ReactElement>;
  return page.then(
    (element) => {
      expect(forbiddenIn(element.props)).toEqual([]);
      return true;
    },
    (error: Error) => {
      expect(error.message).toBe("the not-found page");
      return false;
    },
  );
};

describe("actions", () => {
  it("are all covered here", () => {
    expect(Object.keys(actions).sort()).toEqual(Object.keys(INPUT).sort());
  });

  it.each(["a visitor", "a vendor", "the owner"])("%s cannot make, change or share cards", async (who) => {
    if (who === "a vendor") {
      const account = await registerVendor(ctx);
      await setVendorStatus(account.userId, "approved");
      await as(account.email);
    } else if (who === "the owner") {
      await createOwner(ctx, OWNER);
      await as(OWNER.email, OWNER.password);
    }
    const code = who === "a visitor" ? "UNAUTHENTICATED" : "NOT_FOUND";
    for (const [name, input] of Object.entries(INPUT)) {
      expect(await actions[name]!(input), name).toMatchObject({ ok: false, error: { code } });
    }
    const file = { purpose: "design_photo", name: "x.jpg", type: "image/jpeg", size: 10 };
    expect(await startUploadAction(file)).toMatchObject({ ok: false, error: { code } });
    expect(await SavedDesign.countDocuments()).toBe(0);
  });
});

describe("one customer and another", () => {
  it("cannot read, change, remove, share, print or stop links of each other's cards", async () => {
    const [a, b] = [await customer(), await customer()];
    await as(a.email);
    const { assetId } = await upload(a);
    const menu = await save(MENU);
    const invitation = await save({ ...INVITATION, photoId: assetId });
    const token = await share(menu);
    const link = (await listShareLinks(ctx, "design", new Types.ObjectId(menu)))[0]!;
    expect(await prints("menu_card", menu)).toBe(true);
    expect(await prints("invitation", invitation)).toBe(true);
    expect(await prints("invitation", menu), "the wrong kind of page").toBe(false);
    expect(await photo(assetId)).toBe(200);

    await as(b.email);
    const strange = await upload(a);
    for (const [name, input] of [
      ["saveDesignAction", { ...MENU, id: menu }],
      ["saveDesignAction", { ...INVITATION, photoId: strange.assetId }],
      ["saveDesignAction", { ...INVITATION, photoId: assetId }],
      ["removeDesignAction", menu],
      ["shareDesignAction", { id: menu, days: 7 }],
    ] as const) {
      expect(await actions[name]!(input), name).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    }
    expect(await revokeShareAction(link.id)).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    expect(await prints("menu_card", menu)).toBe(false);
    expect(await prints("invitation", invitation)).toBe(false);
    expect(await photo(assetId)).toBe(404);
    expect(await listDesigns(ctx, b.customerId)).toEqual([]);
    expect(await getOwnDesign(ctx, b.customerId, new Types.ObjectId(menu))).toBeNull();
    expect(await findShare(ctx, token), "still works").not.toBeNull();
  });

  it("cards and their photos stay closed to visitors, vendors and the owner of the business", async () => {
    const a = await customer();
    await as(a.email);
    const { assetId } = await upload(a);
    const menu = await save(MENU);
    const invitation = await save({ ...INVITATION, photoId: assetId });
    const vendor = await registerVendor(ctx);
    await setVendorStatus(vendor.userId, "approved");
    await createOwner(ctx, OWNER);
    for (const person of [null, [vendor.email], [OWNER.email, OWNER.password]] as const) {
      if (person) await as(person[0], person[1]);
      else asVisitor();
      const who = person?.[0] ?? "a visitor";
      expect(await prints("menu_card", menu), who).toBe(false);
      expect(await prints("invitation", invitation), who).toBe(false);
      expect(await photo(assetId), who).toBe(404);
    }
  });
});

describe("a private link", () => {
  it("opens exactly its own card and photo, until it is stopped", async () => {
    const a = await customer();
    await as(a.email);
    const [one, two] = [await upload(a), await upload(a)];
    const mine = await save({ ...INVITATION, photoId: one.assetId });
    const other = await save({ ...INVITATION, photoId: two.assetId });
    const token = await share(mine);
    const link = (await listShareLinks(ctx, "design", new Types.ObjectId(mine)))[0]!;

    asVisitor();
    expect(await prints("invitation", mine, token)).toBe(true);
    expect(await photo(one.assetId, token)).toBe(200);
    expect(await prints("invitation", other, token)).toBe(false);
    expect(await photo(two.assetId, token)).toBe(404);
    expect(await prints("invitation", mine, "A".repeat(43))).toBe(false);
    expect(await photo(one.assetId, "A".repeat(43))).toBe(404);
    expect(await prints("invitation", mine, [token, token])).toBe(false);

    await as(a.email);
    expect(await prints("invitation", mine, "A".repeat(43)), "a wrong link is not helped by being signed in").toBe(false);
    expect(await revokeShareAction(link.id)).toMatchObject({ ok: true });
    asVisitor();
    expect(await prints("invitation", mine, token)).toBe(false);
    expect(await photo(one.assetId, token)).toBe(404);
  });

  it("ends when its card is removed", async () => {
    const a = await customer();
    await as(a.email);
    const menu = await save(MENU);
    const token = await share(menu);
    expect(await actions.removeDesignAction!(menu)).toMatchObject({ ok: true });
    expect(await findShare(ctx, token)).toBeNull();
    expect(await listDesigns(ctx, a.customerId)).toEqual([]);
    expect(await prints("menu_card", menu)).toBe(false);
    expect(await actions.saveDesignAction!({ ...MENU, id: menu })).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
  });
});

describe("saving", () => {
  it("keeps the words, refuses an old version and unknown templates", async () => {
    const a = await customer();
    await as(a.email);
    const menu = await save({ ...MENU, content: { ...MENU.content, title: { en: "  <b>Feast</b>\n", bn: "শ্রী ক্ষ ন্ত্র র্দ্ধ" } } });
    const read = () => getOwnDesign(ctx, a.customerId, new Types.ObjectId(menu));
    expect((await read())!.content.title.bn).toBe("শ্রী ক্ষ ন্ত্র র্দ্ধ".normalize("NFC"));
    expect(await actions.saveDesignAction!({ ...MENU, id: menu, version: 0, template: "thala" })).toMatchObject({ ok: true });
    expect(await read()).toMatchObject({ template: "thala", version: 1 });
    expect(await actions.saveDesignAction!({ ...MENU, id: menu, version: 0 })).toMatchObject({ ok: false, error: { code: "CONFLICT" } });
    expect(await actions.saveDesignAction!({ ...INVITATION, id: menu, version: 1 }), "the other kind").toMatchObject({ ok: false });
    for (const wrong of [{ template: "mandap" }, { colorSet: 3 }, { language: "hi" }, { content: { ...MENU.content, date: "2027-02-31" } }]) {
      expect(await actions.saveDesignAction!({ ...MENU, ...wrong }), JSON.stringify(wrong)).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
    }
  });

  it("removes the old photo when it is replaced or taken off", async () => {
    const a = await customer();
    await as(a.email);
    const [one, two] = [await upload(a), await upload(a)];
    const card = await save({ ...INVITATION, photoId: one.assetId });
    await save({ ...INVITATION, id: card, version: 0, photoId: two.assetId });
    expect(await storage.inspect(one.key, "private")).toBeNull();
    expect(await photo(two.assetId)).toBe(200);
    await save({ ...INVITATION, id: card, version: 1 });
    expect(await storage.inspect(two.key, "private")).toBeNull();
  });

  it("stops at the highest number of cards", async () => {
    const a = await customer();
    await SavedDesign.collection.insertMany(
      Array.from({ length: DESIGN_LIMITS.perCustomer }, () => ({
        ...ctx, customerId: a.customerId, kind: "menu_card", templateKey: "layers", colorSet: 0, language: "bn", data: MENU.content,
        photoAssetId: null, archivedAt: null, isDemo: false, version: 0, createdAt: new Date(), updatedAt: new Date(),
      })),
    );
    await as(a.email);
    expect(await actions.saveDesignAction!(MENU)).toMatchObject({ ok: false, error: { messageKey: "designs.full" } });
  });
});

it("removing a customer's details removes their cards, photos and links (SEC-12)", async () => {
  const [a, b] = [await customer(), await customer()];
  await as(a.email);
  const { assetId, key } = await upload(a);
  const token = await share(await save({ ...INVITATION, photoId: assetId }));
  await as(b.email);
  await save(MENU);
  await createOwner(ctx, OWNER);
  await as(OWNER.email, OWNER.password);
  const { requireOwner } = await import("@/lib/auth/guards");
  const owner = await requireOwner();
  await deleteCustomerAccount(owner, a.customerId);
  expect(await findShare(ctx, token)).toBeNull();
  expect(await SavedDesign.countDocuments({ customerId: a.customerId })).toBe(0);
  expect(await storage.inspect(key, "private")).toBeNull();
  expect(await listDesigns(ctx, b.customerId)).toHaveLength(1);
});
