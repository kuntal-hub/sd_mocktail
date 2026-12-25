import { Types } from "mongoose";
import { connectDb } from "@/lib/db/mongoose";
import { publicCache } from "@/lib/db/public-cache";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { DECOR_AREAS, type DecorArea } from "./constants";
import { Theme, type ThemeDoc } from "./model";
import type { ThemeFormValues } from "./schema";

interface L10n {
  en: string;
  bn: string;
}
/** Bengali falls back to English, so pages can show `text[locale]`. */
const l10n = (v: { en?: string | null; bn?: string | null } | null | undefined): L10n => ({ en: v?.en ?? "", bn: v?.bn || (v?.en ?? "") });

export interface PublicTheme {
  id: string;
  slug: string;
  name: L10n;
  story: L10n;
  palette: { name: L10n; hex: string }[];
  ideas: { area: DecorArea; text: L10n }[];
  matchingCategories: string[];
}

const toPublic = (row: ThemeDoc): PublicTheme => ({
  id: row._id.toHexString(),
  slug: row.slug,
  name: l10n(row.name),
  story: l10n(row.story),
  palette: row.palette.map((c) => ({ name: l10n(c.name), hex: c.hex })),
  ideas: row.decorIdeas.map((i) => ({ area: i.area as DecorArea, text: l10n(i.text) })),
  matchingCategories: [...row.matchingCategories],
});

/** The collections visitors see, in the owner's order (PUB-09). */
export async function listPublicThemes(ctx: BusinessContext): Promise<PublicTheme[]> {
  return cachedThemes(ctx.businessId.toHexString());
}

async function cachedThemes(businessId: string): Promise<PublicTheme[]> {
  "use cache";
  publicCache("themes");
  await connectDb();
  const ctx = { businessId: new Types.ObjectId(businessId) };
  return (await scoped(Theme, ctx).find({ active: true }).sort({ order: 1 })).map(toPublic);
}

export interface ThemeRow {
  id: string;
  name: string;
  active: boolean;
  palette: string[];
}

export async function listThemes(ctx: BusinessContext): Promise<ThemeRow[]> {
  await connectDb();
  const rows = await scoped(Theme, ctx).find().sort({ order: 1 });
  return rows.map((r) => ({ id: r._id.toHexString(), name: r.name?.en ?? r.slug, active: r.active, palette: r.palette.map((c) => c.hex) }));
}

export async function getThemeForm(ctx: BusinessContext, id: string): Promise<ThemeFormValues | null> {
  if (!/^[a-f0-9]{24}$/i.test(id)) return null;
  await connectDb();
  const row = await scoped(Theme, ctx).findById(id);
  if (!row) return null;
  return {
    id,
    nameEn: row.name?.en ?? "",
    nameBn: row.name?.bn ?? "",
    storyEn: row.story?.en ?? "",
    storyBn: row.story?.bn ?? "",
    palette: row.palette.map((c) => ({ nameEn: c.name?.en ?? "", nameBn: c.name?.bn ?? "", hex: c.hex })),
    ideas: DECOR_AREAS.map((area) => {
      const saved = row.decorIdeas.find((i) => i.area === area);
      return { area, en: saved?.text?.en ?? "", bn: saved?.text?.bn ?? "" };
    }),
    categories: [...row.matchingCategories],
    active: row.active,
    version: row.version,
  };
}
