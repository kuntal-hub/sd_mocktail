export const SLOT_RULES = ["single", "choose_one", "alternatives"] as const;
export type SlotRule = (typeof SLOT_RULES)[number];

export const MENU_STATUSES = ["draft", "active", "archived"] as const;
export type MenuStatus = (typeof MENU_STATUSES)[number];
