import type { SelectedSlot } from "@/core/pricing";
import type { SlotRule } from "./constants";

interface SlotLike {
  key: string;
  rule: SlotRule;
  options: readonly { menuItemId: { toString(): string }; isDefault: boolean }[];
}

/** A menu as the pricing engine takes it: for every place the dishes that are served unless changed. */
export const toSelectedSlots = (sections: readonly { slots: readonly SlotLike[] }[]): SelectedSlot[] =>
  sections.flatMap((s) =>
    s.slots.map((slot) => ({
      key: slot.key,
      rule: slot.rule,
      dishIds: slot.options.filter((o) => o.isDefault || slot.rule === "single").map((o) => o.menuItemId.toString()),
    })),
  );
