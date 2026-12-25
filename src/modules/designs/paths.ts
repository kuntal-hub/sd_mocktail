import type { DesignKind } from "@/core/designs";

const EDITOR = { menu_card: "menu-cards", invitation: "invitations" } as const satisfies Record<DesignKind, string>;
const PRINT = { menu_card: "menu-card", invitation: "invitation" } as const satisfies Record<DesignKind, string>;

/** Where a card is written, without the language; "new" for one that is not saved yet. */
export const designEditorPath = (kind: DesignKind, id = "new") => `/account/designs/${EDITOR[kind]}/${id}`;

/** The page that holds only the card. `token` is the private link it is seen through, if any. */
export const designPrintPath = (kind: DesignKind, id: string, token?: string) =>
  `/print/${PRINT[kind]}/${id}${token ? `?t=${encodeURIComponent(token)}` : ""}`;
