import { connection } from "next/server";
import { type LocalDate, toLocalDate } from "@/core/dates";
import type { BusinessContext } from "@/lib/db/scoped";
import type { ServiceKey } from "@/core/service-types";
import { firstBookableDay } from "@/modules/bookings/availability";
import type { AddOnKind } from "@/modules/catalog/constants";
import { listEventTypes, listPublicCategories, listPublicServices, listServiceReplacements } from "@/modules/catalog/queries";
import type { Text2 } from "@/modules/catalog/dto";
import { listGoneDishes, listPublicDishes } from "@/modules/food/queries";
import { getPublicPricingConfig, listPublicZones } from "@/modules/pricing/queries";
import { listThemeChoices, type ThemeChoice } from "@/modules/themes/queries";
import { type DraftRecord, emptyDraft } from "./draft";
import { menuDishIds } from "./edit";
import { usualType } from "./plate-price";

interface Named {
  id: string;
  name: Text2;
}
/** The other choices of a plan besides its menu. */
export interface PlanChoices {
  eventTypes: Named[];
  zones: Named[];
  /** The first day that can be booked (BME-04) */
  firstDay: LocalDate;
  categories: (Named & { slug: string; key: ServiceKey | null; summary: Text2 })[];
  services: (Named & { slug: string; categoryId: string; category: Text2; addOnKind: AddOnKind | null })[];
  /** Services in the draft that can no longer be booked, for their names */
  goneServices: Named[];
  /** Looks for the decoration, for packages that leave it open */
  themes: ThemeChoice[];
}

export async function planChoices(ctx: BusinessContext, record: DraftRecord | null): Promise<PlanChoices> {
  await connection(); // the first day belongs to the visit
  const [eventTypes, zones, services, gone, themes, categories, firstDay] = await Promise.all([
    listEventTypes(ctx),
    listPublicZones(ctx),
    listPublicServices(ctx),
    listServiceReplacements(ctx, record?.draft.services.map((s) => s.serviceId) ?? []),
    listThemeChoices(ctx, record?.draft.themeId ?? ""),
    listPublicCategories(ctx),
    firstBookableDay(ctx),
  ]);
  const named = ({ id, name }: Named): Named => ({ id, name });
  return {
    eventTypes: eventTypes.map(named),
    zones: zones.map(named),
    firstDay,
    categories: categories.map((c) => ({ id: c.id, slug: c.slug, key: c.illustrationKey, name: c.name, summary: c.summary })),
    services: services.map((s) => ({
      id: s.id,
      slug: s.slug,
      name: s.name,
      categoryId: s.category.id,
      category: s.category.name,
      addOnKind: s.addOnKind,
    })),
    goneServices: gone.map(named),
    themes,
  };
}

/** What every builder page hands to the browser: selling prices, dishes and the open record. No costs. */
export async function builderSetup(ctx: BusinessContext, record: DraftRecord | null) {
  const [config, dishes] = await Promise.all([getPublicPricingConfig(ctx), listPublicDishes(ctx)]);
  await connection(); // "today" belongs to the visit, never to a page prepared ahead of it
  return {
    today: toLocalDate(),
    config,
    dishes,
    gone: record ? await listGoneDishes(ctx, menuDishIds(record.draft.sections)) : [],
    record,
    fallback: emptyDraft({ cateringType: usualType(config) }),
  };
}
