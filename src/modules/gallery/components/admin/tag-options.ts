import type { BusinessContext } from "@/lib/db/scoped";
import { listEventTypes, listPublicCategories } from "@/modules/catalog/queries";
import { listThemes } from "@/modules/themes/queries";
import type { TagOptions } from "./gallery-list";

/** The tags the owner can choose from. */
export async function tagOptions(ctx: BusinessContext): Promise<TagOptions> {
  const [eventTypes, categories, themes] = await Promise.all([listEventTypes(ctx), listPublicCategories(ctx), listThemes(ctx)]);
  return {
    eventTypes: eventTypes.map((e) => ({ value: e.id, label: e.name.en })),
    categories: categories.map((c) => ({ value: c.id, label: c.name.en })),
    themes: themes.map((t) => ({ value: t.id, label: t.name })),
  };
}
