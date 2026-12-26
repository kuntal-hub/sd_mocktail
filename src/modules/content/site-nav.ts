import type { BusinessContext } from "@/lib/db/scoped";
import { listPublicGallery } from "@/modules/gallery/queries";
import { listPublicPackages } from "@/modules/packages/queries";
import { listPublicZones } from "@/modules/pricing/queries";
import { listPublicReviews } from "@/modules/reviews/queries";
import { listPublicThemes } from "@/modules/themes/queries";
import { listPublicVendors } from "@/modules/vendors/public";
import { getPublicBlock } from "./queries";
import { SITE_PATHS, type SiteNavKey } from "./site-paths";

export type { SiteNavKey } from "./site-paths";

/** The pages worth a visit right now: a page without content is left out of every menu (PUB-12). */
export async function getSiteNav(ctx: BusinessContext): Promise<SiteNavKey[]> {
  const [packages, gallery, themes, reviews, zones, team, faq, vendors] = await Promise.all([
    listPublicPackages(ctx),
    listPublicGallery(ctx),
    listPublicThemes(ctx),
    listPublicReviews(ctx),
    listPublicZones(ctx),
    getPublicBlock(ctx, "team"),
    getPublicBlock(ctx, "faq"),
    listPublicVendors(ctx),
  ]);
  const empty: Partial<Record<SiteNavKey, boolean>> = {
    packages: packages.length === 0,
    gallery: gallery.length === 0,
    themes: themes.length === 0,
    reviews: reviews.items.length === 0,
    compare: vendors.length === 0,
    team: team.items.length === 0,
    faq: faq.items.length === 0,
    // The transport zones the owner chooses to show (D-022).
    areas: zones.length === 0,
  };
  return (Object.keys(SITE_PATHS) as SiteNavKey[]).filter((key) => !empty[key]);
}
