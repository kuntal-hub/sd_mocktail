import { Types } from "mongoose";
import { toLocalDate } from "@/core/dates";
import { AppError } from "@/core/errors";

import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { cleanText } from "@/lib/sanitize";
import { MenuItem } from "@/modules/food/model";
import { getPricingConfig } from "@/modules/pricing/queries";
import {
  type DraftSaved,
  type DraftSaveInput,
  type DraftSection,
  type PackageToPrice,
  type PlanDraft,
  priceDraft,
  samePrice,
  type SavedPrice,
  savedPrice,
} from "./draft";
import { menuDishIds } from "./edit";
import type { LastPrice, MenuSection } from "./model";

/* Server-only helpers for saving and opening drafts; nothing here writes. */

/** Typed by people, so cleaned before it is stored (SEC-08). */
export const cleanDraft = (draft: PlanDraft): PlanDraft => ({
  ...draft,
  name: cleanText(draft.name),
  notes: cleanText(draft.notes, { multiline: true }),
  venue: cleanText(draft.venue),
  place: cleanText(draft.place),
  sections: draft.sections.map((s) => ({
    ...s,
    title: { en: cleanText(s.title.en) || "Menu", bn: cleanText(s.title.bn) },
    slots: s.slots.map((slot) => ({ ...slot, note: { en: cleanText(slot.note.en), bn: cleanText(slot.note.bn) } })),
  })),
});

/** Dishes must be of this business. Ones that can no longer be ordered may stay; the price says so. */
export async function checkDishes(ctx: BusinessContext, sections: readonly DraftSection[]): Promise<void> {
  const ids = menuDishIds(sections);
  const known = await scoped(MenuItem, ctx, { includeArchived: true }).countDocuments({ _id: { $in: ids } });
  if (known !== ids.length) throw new AppError("VALIDATION");
}

export interface ServerPrice {
  lastPrice: LastPrice | null;
  answer: Pick<DraftSaved, "price" | "priceChanged" | "config">;
}

/** The server's own price for what is being saved, and whether the customer was looking at another one. */
export async function priceOnServer(
  ctx: BusinessContext,
  draft: PlanDraft,
  shown: DraftSaveInput["shown"],
  pkg: PackageToPrice | null = null,
): Promise<ServerPrice> {
  const config = await getPricingConfig(ctx);
  const at = new Date();
  const result = priceDraft(config, draft, toLocalDate(at), pkg);
  const price = savedPrice(result, at);
  const priceChanged = shown !== null && !samePrice(shown, result);
  return {
    lastPrice: price && { ...price, at },
    answer: { price, priceChanged, config: priceChanged ? config : null },
  };
}

export const storedSections = (sections: readonly DraftSection[]): MenuSection[] =>
  sections.map((s) => ({
    key: s.key,
    title: s.title,
    slots: s.slots.map((slot) => ({
      key: slot.key,
      rule: slot.rule,
      note: slot.note,
      options: slot.options.map((o) => ({ menuItemId: new Types.ObjectId(o.menuItemId), isDefault: o.isDefault })),
    })),
  }));

export const draftSections = (sections: readonly MenuSection[]): DraftSection[] =>
  sections.map((s) => ({
    key: s.key,
    title: { en: s.title.en, bn: s.title.bn ?? "" },
    slots: s.slots.map((slot) => ({
      key: slot.key,
      rule: slot.rule,
      note: { en: slot.note?.en ?? "", bn: slot.note?.bn ?? "" },
      options: slot.options.map((o) => ({
        menuItemId: o.menuItemId.toHexString(),
        // Templates may leave the mark off where there is only one dish.
        isDefault: o.isDefault || slot.options.length === 1,
      })),
    })),
  }));

export const priceOut = (last: LastPrice | null): SavedPrice | null =>
  last && { status: last.status, totalPaise: last.totalPaise, configVersion: last.configVersion, at: last.at.toISOString() };
