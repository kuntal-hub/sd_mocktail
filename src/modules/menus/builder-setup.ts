import { connection } from "next/server";
import { toLocalDate } from "@/core/dates";
import { CATERING_TYPES, type PricingConfig } from "@/core/pricing";
import type { BusinessContext } from "@/lib/db/scoped";
import { listEventTypes, listPublicServices, listServiceReplacements } from "@/modules/catalog/queries";
import type { Text2 } from "@/modules/catalog/dto";
import { listGoneDishes, listPublicDishes } from "@/modules/food/queries";
import { getPublicPricingConfig, listPublicZones } from "@/modules/pricing/queries";
import { type DraftRecord, emptyDraft } from "./draft";
import { menuDishIds } from "./edit";

/** Complete catering if it is offered, else the first type that is. Always shown and easy to change. */
const usualType = (config: PricingConfig) =>
  config.catering.types.COMPLETE.enabled ? "COMPLETE" : (CATERING_TYPES.find((type) => config.catering.types[type].enabled) ?? "COMPLETE");

interface Named {
  id: string;
  name: Text2;
}
/** The other choices of a plan besides its menu. */
export interface PlanChoices {
  eventTypes: Named[];
  zones: Named[];
  services: (Named & { category: Text2 })[];
  /** Services in the draft that can no longer be booked, for their names */
  goneServices: Named[];
}

export async function planChoices(ctx: BusinessContext, record: DraftRecord | null): Promise<PlanChoices> {
  const [eventTypes, zones, services, gone] = await Promise.all([
    listEventTypes(ctx),
    listPublicZones(ctx),
    listPublicServices(ctx),
    listServiceReplacements(ctx, record?.draft.services.map((s) => s.serviceId) ?? []),
  ]);
  const named = ({ id, name }: Named): Named => ({ id, name });
  return {
    eventTypes: eventTypes.map(named),
    zones: zones.map(named),
    services: services.map((s) => ({ id: s.id, name: s.name, category: s.category.name })),
    goneServices: gone.map(named),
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
