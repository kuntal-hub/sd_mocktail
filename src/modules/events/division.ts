import { sum, type Paise } from "@/core/money";
import type { PriceLine } from "@/core/pricing";
import { hasFood, type PlanDraft } from "@/modules/menus/draft";
import type { PlanCategory, PlanService } from "./wizard";

/** A customer's division of their budget beside the estimate (BGT-01, CUS-05). Pure and safe for browsers. */
export interface DivisionRow {
  categoryId: string;
  /** what the customer sets aside; null = nothing entered */
  plannedPaise: Paise | null;
  /** from the engine's lines; null while something in it has no price, or nothing is chosen yet */
  estimatedPaise: Paise | null;
  chosen: boolean;
}

const OWN_ROW: readonly PriceLine["kind"][] = ["transport", "discount", "tax", "rounding"];
/** Every amount together, or null as soon as one is missing: a part of a price is never shown as the price. */
const together = (lines: readonly PriceLine[]) =>
  lines.length === 0 || lines.some((l) => l.amountPaise === null) ? null : sum(lines.map((l) => l.amountPaise!));

export const linesOfService = (lines: readonly PriceLine[], serviceId: string) => lines.filter((l) => l.id.startsWith(`service:${serviceId}`));
export const linesOfFood = (lines: readonly PriceLine[]) => lines.filter((l) => !l.id.startsWith("service:") && !OWN_ROW.includes(l.kind));

export function divide(
  draft: PlanDraft,
  lines: readonly PriceLine[],
  categories: readonly PlanCategory[],
  services: readonly PlanService[],
): { rows: DivisionRow[]; plannedPaise: Paise; otherPaise: Paise | null } {
  const rows = categories
    .filter((c) => draft.categoryIds.includes(c.id))
    .map((c): DivisionRow => {
      const mine = draft.services.filter((s) => services.find((x) => x.id === s.serviceId)?.categoryId === c.id);
      const food = c.key === "catering" && hasFood(draft);
      return {
        categoryId: c.id,
        plannedPaise: draft.allocations.find((a) => a.categoryId === c.id)?.paise ?? null,
        estimatedPaise: together([...(food ? linesOfFood(lines) : []), ...mine.flatMap((s) => linesOfService(lines, s.serviceId))]),
        chosen: food || mine.length > 0,
      };
    });
  const other = lines.filter((l) => OWN_ROW.includes(l.kind));
  return { rows, plannedPaise: sum(rows.map((r) => r.plannedPaise ?? 0)), otherPaise: other.length === 0 ? 0 : together(other) };
}

/** Sets or clears what is set aside for one category; amounts for categories no longer wanted go too. */
export function allocate(draft: Pick<PlanDraft, "allocations" | "categoryIds">, categoryId: string, paise: Paise | null): PlanDraft["allocations"] {
  const others = draft.allocations.filter((a) => a.categoryId !== categoryId && draft.categoryIds.includes(a.categoryId));
  return paise === null ? others : [...others, { categoryId, paise }];
}