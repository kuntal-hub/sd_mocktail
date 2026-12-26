import type { Types } from "mongoose";
import { AppError, notFound } from "@/core/errors";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { updateVersioned } from "@/lib/db/versioned";
import { cleanText } from "@/lib/sanitize";
import { recordAudit } from "@/modules/system/service";
import { Vendor, type VendorDoc } from "./model";
import type { FeatureInput, PublicProfileInput } from "./schema";

type Owner = BusinessContext & { userId: Types.ObjectId };

const audit = (owner: Owner, action: string, id: string, before: Record<string, unknown>, after: Record<string, unknown>) =>
  recordAudit(owner, { actorUserId: owner.userId, actorRole: "owner", category: "content", action, entity: "vendor", entityId: id, before, after });

const pricesOf = (rows: readonly { serviceKey: string; paise?: number | null }[] | undefined) =>
  Object.fromEntries((rows ?? []).map((p) => [`from ${p.serviceKey}`, p.paise ?? null]));

/** What the website says about a vendor (CMP-02, IMP-09). The owner writes all of it. */
export async function savePublicProfile(owner: Owner, input: PublicProfileInput): Promise<void> {
  await withTransaction(async () => {
    const before = (await scoped(Vendor, owner).findById(input.id)) as VendorDoc | null;
    if (!before) throw notFound();
    if (input.published && before.status !== "approved") throw new AppError("ILLEGAL_TRANSITION");
    const was = before.publicProfile;
    const fromPrices = input.prices.flatMap((p) => (p.paise === null ? [] : [{ serviceKey: p.serviceKey, paise: p.paise }]));
    await updateVersioned(Vendor, owner, input.id, input.version, {
      $set: {
        "publicProfile.published": input.published,
        "publicProfile.displayName": cleanText(input.name, { maxLength: 100 }) || null,
        "publicProfile.summary": {
          en: cleanText(input.summaryEn, { multiline: true, maxLength: 500 }),
          bn: cleanText(input.summaryBn, { multiline: true, maxLength: 500 }),
        },
        "publicProfile.fromPrices": fromPrices,
        // Nobody can be put forward who is not there.
        ...(input.published ? {} : { "publicProfile.featured": false }),
      },
    });
    await audit(
      owner,
      "vendor.public",
      input.id,
      { published: was?.published ?? false, name: was?.displayName ?? null, ...pricesOf(was?.fromPrices) },
      { published: input.published, name: input.name || null, ...pricesOf(fromPrices) },
    );
  });
}

/** The ones put forward, in the order visitors see them (CMP-05). */
const featured = (owner: Owner) =>
  Vendor.find({ businessId: owner.businessId, archivedAt: null, "publicProfile.featured": true }).sort({ "publicProfile.featuredOrder": 1, _id: 1 }).lean<VendorDoc[]>();

async function reorder(rows: readonly VendorDoc[]): Promise<void> {
  for (const [order, row] of rows.entries()) {
    if (row.publicProfile?.featuredOrder !== order) {
      await Vendor.updateOne({ _id: row._id }, { $set: { "publicProfile.featuredOrder": order }, $inc: { version: 1 } });
    }
  }
}

export async function featureVendor(owner: Owner, input: FeatureInput): Promise<void> {
  await withTransaction(async () => {
    const vendor = (await scoped(Vendor, owner).findById(input.id)) as VendorDoc | null;
    if (!vendor) throw notFound();
    if ((vendor.publicProfile?.featured ?? false) === input.featured) return;
    if (input.featured && (vendor.status !== "approved" || !vendor.publicProfile?.published)) throw new AppError("ILLEGAL_TRANSITION");
    const last = (await featured(owner)).length;
    await Vendor.updateOne(
      { _id: vendor._id },
      { $set: { "publicProfile.featured": input.featured, "publicProfile.featuredOrder": input.featured ? last : 0 }, $inc: { version: 1 } },
    );
    await reorder(await featured(owner));
    await audit(owner, "vendor.featured", input.id, { featured: !input.featured }, { featured: input.featured });
  });
}

export async function moveFeatured(owner: Owner, id: string, direction: "up" | "down"): Promise<void> {
  await withTransaction(async () => {
    const rows = await featured(owner);
    const from = rows.findIndex((r) => r._id.toHexString() === id);
    if (from < 0) throw notFound();
    const to = direction === "up" ? from - 1 : from + 1;
    if (to < 0 || to >= rows.length) return;
    [rows[from], rows[to]] = [rows[to]!, rows[from]!];
    await reorder(rows);
    await audit(owner, "vendor.featuredMoved", id, { position: from + 1 }, { position: to + 1 });
  });
}
