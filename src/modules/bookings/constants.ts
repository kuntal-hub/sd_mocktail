/** What a customer may ask to change after a price was accepted (IMP-07). */
export const CHANGE_KINDS = ["guest_count", "menu", "services", "other"] as const;
export type ChangeKind = (typeof CHANGE_KINDS)[number];

export const CHANGE_KIND_NAMES: Readonly<Record<ChangeKind, string>> = {
  guest_count: "Number of guests",
  menu: "Menu",
  services: "Services",
  other: "Something else",
};

/** Who does a service (WF-05). Never shown to customers. */
export const FULFILMENT_NAMES = { in_house: "Our own team", vendor: "A vendor" } as const;