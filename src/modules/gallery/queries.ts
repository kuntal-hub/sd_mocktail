import { Types } from "mongoose";
import { limits } from "@/config/limits";
import { connectDb } from "@/lib/db/mongoose";
import { publicCache } from "@/lib/db/public-cache";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { listEventTypes, listPublicCategories } from "@/modules/catalog/queries";
import { getPictures, type Picture, publicMediaUrls } from "@/modules/media/queries";
import { listPublicThemes } from "@/modules/themes/queries";
import type { BudgetRange, GalleryKind, GuestRange } from "./constants";
import { GalleryItem, type GalleryItemDoc } from "./model";
import type { GalleryItemFormValues } from "./schema";

interface L10n {
  en: string;
  bn: string;
}
interface Tag {
  slug: string;
  name: L10n;
}

/** What a visitor sees of a gallery item. No event date, booking or consent note: those are private. */
export interface PublicGalleryItem {
  id: string;
  kind: GalleryKind;
  title: L10n;
  caption: L10n;
  picture: Picture | null;
  videoUrl: string | null;
  youtubeId: string | null;
  eventType: Tag | null;
  categories: Tag[];
  theme: Tag | null;
  budgetRange: BudgetRange | null;
  guestRange: GuestRange | null;
  featured: boolean;
  /** drawn for development, never real work and never on the live site (D-091) */
  sample: boolean;
}

const l10n = (v: { en?: string | null; bn?: string | null } | null | undefined): L10n => ({ en: v?.en ?? "", bn: v?.bn || (v?.en ?? "") });
const PUBLIC_MAX = 500;

async function publishedItems(businessId: string): Promise<PublicGalleryItem[]> {
  "use cache";
  publicCache("gallery", "catalog", "themes");
  await connectDb();
  const ctx = { businessId: new Types.ObjectId(businessId) };
  const rows = await scoped(GalleryItem, ctx).find({ status: "published" }).sort({ order: 1, _id: 1 }).limit(PUBLIC_MAX);
  const assets = rows.map((r) => r.mediaAssetId);
  const [pictures, urls, eventTypes, categories, themes] = await Promise.all([
    getPictures(ctx, assets),
    publicMediaUrls(ctx, rows.flatMap((r) => (r.kind === "video" && r.mediaAssetId ? [r.mediaAssetId] : []))),
    listEventTypes(ctx),
    listPublicCategories(ctx),
    listPublicThemes(ctx),
  ]);
  const tag = (list: { id: string; slug: string; name: L10n }[], id: Types.ObjectId | null | undefined): Tag | null => {
    const found = id ? list.find((x) => x.id === id.toHexString()) : undefined;
    return found ? { slug: found.slug, name: found.name } : null;
  };
  return rows
    .map((r): PublicGalleryItem => ({
      id: r._id.toHexString(),
      kind: r.kind,
      title: l10n(r.title),
      caption: l10n(r.caption),
      picture: (r.mediaAssetId && pictures.get(r.mediaAssetId.toHexString())) || null,
      videoUrl: (r.kind === "video" && r.mediaAssetId && urls.get(r.mediaAssetId.toHexString())) || null,
      youtubeId: r.youtubeId ?? null,
      eventType: tag(eventTypes, r.eventTypeId),
      categories: r.categoryIds.flatMap((id) => tag(categories, id) ?? []),
      theme: tag(themes, r.themeId),
      budgetRange: r.budgetRange ?? null,
      guestRange: r.guestRange ?? null,
      featured: r.featured,
      sample: r.isDemo,
    }))
    .filter((item) => item.picture || item.videoUrl || item.youtubeId); // a lost file shows nothing broken
}

export interface GalleryFilter {
  eventType?: string;
  category?: string;
  theme?: string;
  budget?: string;
  featured?: boolean;
}

/** Published items in the owner's order (PUB-08). */
export async function listPublicGallery(ctx: BusinessContext, filter: GalleryFilter = {}): Promise<PublicGalleryItem[]> {
  const items = await publishedItems(ctx.businessId.toHexString());
  return items.filter(
    (i) =>
      (!filter.eventType || i.eventType?.slug === filter.eventType) &&
      (!filter.category || i.categories.some((c) => c.slug === filter.category)) &&
      (!filter.theme || i.theme?.slug === filter.theme) &&
      (!filter.budget || i.budgetRange === filter.budget) &&
      (filter.featured === undefined || i.featured === filter.featured),
  );
}

// ---------------------------------------------------------------------------------------------
// Owner
// ---------------------------------------------------------------------------------------------

export interface GalleryRow {
  id: string;
  kind: GalleryKind;
  title: string;
  thumb: string | null;
  eventTypeId: string | null;
  categoryIds: string[];
  themeId: string | null;
  featured: boolean;
  consent: boolean;
  published: boolean;
  sample: boolean;
}

export type GalleryView = "all" | "unpublished" | "published";

export async function listGalleryItems(
  ctx: BusinessContext,
  { view, page }: { view: GalleryView; page: number },
): Promise<{ items: GalleryRow[]; total: number; totalPages: number }> {
  await connectDb();
  const filter = view === "all" ? {} : { status: view };
  const size = 24;
  const [rows, total] = await Promise.all([
    scoped(GalleryItem, ctx).find(filter).sort({ order: 1, _id: 1 }).skip((page - 1) * size).limit(Math.min(size, limits.pagination.maxPageSize)),
    scoped(GalleryItem, ctx).countDocuments(filter),
  ]);
  const pictures = await getPictures(ctx, rows.map((r) => r.mediaAssetId));
  return {
    total,
    totalPages: Math.max(1, Math.ceil(total / size)),
    items: rows.map((r) => ({
      id: r._id.toHexString(),
      kind: r.kind,
      title: r.title?.en || r.sourcePath || "No title yet",
      thumb: smallest(r, pictures),
      eventTypeId: r.eventTypeId?.toHexString() ?? null,
      categoryIds: r.categoryIds.map((id) => id.toHexString()),
      themeId: r.themeId?.toHexString() ?? null,
      featured: r.featured,
      consent: r.consent,
      published: r.status === "published",
      sample: r.isDemo,
    })),
  };
}

const smallest = (row: Pick<GalleryItemDoc, "mediaAssetId">, pictures: Map<string, Picture>): string | null => {
  const picture = row.mediaAssetId ? pictures.get(row.mediaAssetId.toHexString()) : undefined;
  return picture ? (picture.webp.split(" ")[0] ?? picture.src) : null;
};

export interface GalleryItemRecord {
  values: GalleryItemFormValues;
  kind: GalleryKind;
  picture: Picture | null;
  videoUrl: string | null;
  youtubeId: string | null;
  published: boolean;
  confirmedAt: string | null;
  sample: boolean;
}

export async function getGalleryItem(ctx: BusinessContext, id: string): Promise<GalleryItemRecord | null> {
  if (!/^[a-f0-9]{24}$/i.test(id)) return null;
  await connectDb();
  const row = await scoped(GalleryItem, ctx).findById(id);
  if (!row) return null;
  const pictures = await getPictures(ctx, [row.mediaAssetId]);
  const urls = row.kind === "video" && row.mediaAssetId ? await publicMediaUrls(ctx, [row.mediaAssetId]) : new Map<string, string>();
  const assetId = row.mediaAssetId?.toHexString() ?? "";
  return {
    values: {
      id,
      titleEn: row.title?.en ?? "",
      titleBn: row.title?.bn ?? "",
      captionEn: row.caption?.en ?? "",
      captionBn: row.caption?.bn ?? "",
      eventTypeId: row.eventTypeId?.toHexString() ?? "",
      categoryIds: row.categoryIds.map((c) => c.toHexString()),
      themeId: row.themeId?.toHexString() ?? "",
      budgetRange: row.budgetRange ?? "",
      guestRange: row.guestRange ?? "",
      eventDate: row.eventDate ?? "",
      featured: row.featured,
      consentNote: row.consentNote ?? "",
      version: row.version,
    },
    kind: row.kind,
    picture: pictures.get(assetId) ?? null,
    videoUrl: urls.get(assetId) ?? null,
    youtubeId: row.youtubeId ?? null,
    published: row.status === "published",
    confirmedAt: row.realEventConfirmedAt?.toISOString() ?? null,
    sample: row.isDemo,
  };
}

/** Which of these files are in the gallery already (asset import, AST-06). */
export async function findImportedHashes(ctx: BusinessContext, hashes: string[]): Promise<Set<string>> {
  await connectDb();
  const rows = await scoped(GalleryItem, ctx, { includeArchived: true }).find({ contentHash: { $in: hashes } });
  return new Set(rows.flatMap((r) => r.contentHash ?? []));
}
