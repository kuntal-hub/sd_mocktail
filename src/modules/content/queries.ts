import { Types } from "mongoose";
import { connectDb } from "@/lib/db/mongoose";
import { publicCache } from "@/lib/db/public-cache";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { getPictures, type Picture } from "@/modules/media/queries";
import { BLOCK_KEYS, type BlockKey, isPolicy, POLICY_KEYS } from "./blocks";
import { SiteContent, type SiteContentDoc } from "./model";
import { POLICY_DRAFTS } from "./policy-drafts";
import type { ContentBlockForm } from "./schema";

export interface L10n {
  en: string;
  bn: string;
}
/** Bengali falls back to English, so pages can show `text[locale]`. */
const l10n = (value: { en?: string | null; bn?: string | null } | null | undefined): L10n => ({
  en: value?.en ?? "",
  bn: value?.bn || (value?.en ?? ""),
});

export interface ContentItem {
  title: L10n;
  text: L10n;
  picture: Picture | null;
}
export interface PublicBlock {
  heading: L10n;
  text: L10n;
  items: ContentItem[];
  /** false for a policy the owner has not confirmed yet: the page then says it is a draft */
  reviewed: boolean;
  updatedAt: string | null;
}

type Items = Pick<SiteContentDoc, "items">["items"];
const startingItems = (key: BlockKey): Items => (isPolicy(key) ? (POLICY_DRAFTS[key] as unknown as Items) : ([] as unknown as Items));

/** What the website shows for one block. A policy the owner has never saved shows its draft. */
export async function getPublicBlock(ctx: BusinessContext, key: BlockKey): Promise<PublicBlock> {
  return cachedBlock(ctx.businessId.toHexString(), key);
}

async function cachedBlock(businessId: string, key: BlockKey): Promise<PublicBlock> {
  "use cache";
  publicCache("site");
  await connectDb();
  const ctx = { businessId: new Types.ObjectId(businessId) };
  const row = await scoped(SiteContent, ctx).findOne({ key });
  const items = row ? row.items : startingItems(key);
  const pictures = await getPictures(ctx, items.map((i) => i.photoAssetId));
  return {
    heading: l10n(row?.heading),
    text: l10n(row?.text),
    items: items.map((i) => ({
      title: l10n(i.title),
      text: l10n(i.text),
      picture: (i.photoAssetId && pictures.get(i.photoAssetId.toString())) || null,
    })),
    reviewed: !isPolicy(key) || Boolean(row?.reviewedAt),
    updatedAt: row?.updatedAt.toISOString() ?? null,
  };
}

/** The owner's form for one block, with the addresses of its photos. Owner only. */
export async function getBlockForm(
  ctx: BusinessContext,
  key: BlockKey,
): Promise<{ values: ContentBlockForm; photos: Record<string, string> }> {
  await connectDb();
  const row = await scoped(SiteContent, ctx).findOne({ key });
  const items = row ? row.items : startingItems(key);
  const pictures = await getPictures(ctx, items.map((i) => i.photoAssetId));
  return {
    values: {
      key,
      headingEn: row?.heading?.en ?? "",
      headingBn: row?.heading?.bn ?? "",
      textEn: row?.text?.en ?? "",
      textBn: row?.text?.bn ?? "",
      items: items.map((i) => ({
        titleEn: i.title?.en ?? "",
        titleBn: i.title?.bn ?? "",
        textEn: i.text?.en ?? "",
        textBn: i.text?.bn ?? "",
        photoId: i.photoAssetId?.toString() ?? "",
      })),
      reviewed: Boolean(row?.reviewedAt),
      version: row?.version ?? 0,
    },
    photos: Object.fromEntries([...pictures].map(([id, p]) => [id, p.src])),
  };
}

export interface BlockSummary {
  key: BlockKey;
  /** nothing saved yet */
  untouched: boolean;
  items: number;
  hasText: boolean;
  reviewed: boolean;
}

export async function listBlocks(ctx: BusinessContext): Promise<BlockSummary[]> {
  await connectDb();
  const rows = new Map((await scoped(SiteContent, ctx).find()).map((r) => [r.key, r]));
  return BLOCK_KEYS.map((key) => {
    const row = rows.get(key);
    return {
      key,
      untouched: !row,
      items: row?.items.length ?? 0,
      hasText: Boolean(row?.text?.en || row?.heading?.en),
      reviewed: Boolean(row?.reviewedAt),
    };
  });
}

/** For the setup guide (PUB-13): how many policies still wait for the owner. */
export async function countDraftPolicies(ctx: BusinessContext): Promise<number> {
  await connectDb();
  const reviewed = await scoped(SiteContent, ctx).countDocuments({ key: { $in: [...POLICY_KEYS] }, reviewedAt: { $ne: null } });
  return POLICY_KEYS.length - reviewed;
}
