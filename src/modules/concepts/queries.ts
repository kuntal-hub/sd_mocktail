import type { Types } from "mongoose";
import type { ConceptSource } from "@/core/concepts";
import { suitablePictures } from "@/core/concepts";
import { hasAssistant } from "@/lib/ai";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import type { LightboxItem } from "@/components/site/lightbox";
import { getAssistLimits } from "@/modules/business/queries";
import type { Text2 } from "@/modules/catalog/dto";
import { listEventTypes, listPublicServices } from "@/modules/catalog/queries";
import { forLightbox } from "@/modules/gallery/present";
import { listPublicGallery } from "@/modules/gallery/queries";
import { DECOR_AREAS } from "@/modules/themes/constants";
import { listPublicThemes, type PublicTheme } from "@/modules/themes/queries";
import { DesignConcept, type DesignConceptDoc } from "./model";
import type { ConceptValues } from "./schema";

type Self = BusinessContext & { customerId: Types.ObjectId };

export interface StudioChoices {
  eventTypes: { id: string; slug: string; name: Text2 }[];
  themes: PublicTheme[];
  services: { id: string; name: Text2; category: Text2 }[];
}
export async function getStudioChoices(ctx: BusinessContext): Promise<StudioChoices> {
  const [eventTypes, themes, services] = await Promise.all([listEventTypes(ctx), listPublicThemes(ctx), listPublicServices(ctx)]);
  return {
    eventTypes: eventTypes.map(({ id, slug, name }) => ({ id, slug, name })),
    themes,
    services: services.map((s) => ({ id: s.id, name: s.name, category: s.category.name })),
  };
}

/** Whether ideas can be asked for at all. Without a key, or with a limit of 0, there is only the planner (AI-06). */
export async function canAssist(ctx: BusinessContext): Promise<boolean> {
  if (!hasAssistant()) return false;
  const limits = await getAssistLimits(ctx);
  return limits.perCustomer > 0 && limits.perDay > 0;
}

const toValues = (row: DesignConceptDoc): ConceptValues => ({
  id: row._id.toHexString(),
  version: row.version,
  source: row.source,
  eventTypeId: row.eventTypeId?.toHexString() ?? "",
  themeId: row.themeId?.toHexString() ?? "",
  setting: row.setting ?? "",
  name: row.name,
  story: row.story ?? "",
  palette: row.palette.map((c) => ({ name: c.name ?? "", hex: c.hex })),
  areas: DECOR_AREAS.map((area) => ({ area, text: row.areas.find((a) => a.area === area)?.text ?? "" })),
  menuMood: row.menuMood ?? "",
  serviceIds: row.serviceIds.map((id) => id.toHexString()),
});

/** The customer's own look, or null: someone else's is simply not there (SEC-02). */
export async function getConcept(self: Self, id: string): Promise<ConceptValues | null> {
  if (!/^[a-f0-9]{24}$/i.test(id)) return null;
  await connectDb();
  const row = await scoped(DesignConcept, self).findOne({ _id: id, customerId: self.customerId });
  return row ? toValues(row) : null;
}

export interface ConceptRow {
  id: string;
  name: string;
  source: ConceptSource;
  colours: string[];
  updatedAt: string;
}
export async function listConcepts(self: Self): Promise<ConceptRow[]> {
  await connectDb();
  const rows = await scoped(DesignConcept, self).find({ customerId: self.customerId }).sort({ updatedAt: -1, _id: -1 }).limit(100);
  return rows.map((r) => ({ id: r._id.toHexString(), name: r.name, source: r.source, colours: r.palette.map((c) => c.hex), updatedAt: r.updatedAt.toISOString() }));
}

/** Pictures of real work that suit a look, chosen by their tags (AI-03). Nothing is ever drawn for it. */
export async function findSuitablePictures(ctx: BusinessContext, look: Pick<ConceptValues, "themeId" | "eventTypeId" | "serviceIds">, locale: "en" | "bn"): Promise<LightboxItem[]> {
  const [gallery, themes, eventTypes, services] = await Promise.all([listPublicGallery(ctx), listPublicThemes(ctx), listEventTypes(ctx), listPublicServices(ctx)]);
  const theme = themes.find((x) => x.id === look.themeId);
  const chosen = services.filter((s) => look.serviceIds.includes(s.id)).map((s) => s.category.slug);
  return forLightbox(
    suitablePictures(gallery, {
      theme: theme?.slug ?? "",
      eventType: eventTypes.find((x) => x.id === look.eventTypeId)?.slug ?? "",
      categories: chosen.length > 0 ? chosen : (theme?.matchingCategories ?? []),
    }),
    locale,
  );
}
