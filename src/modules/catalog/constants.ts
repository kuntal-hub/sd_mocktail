export const SERVICE_STATUSES = ["draft", "active", "archived"] as const;
export type ServiceStatus = (typeof SERVICE_STATUSES)[number];

/** Who does the work: the team itself or a vendor (WF-05). Never shown to customers. */
export const FULFILMENTS = ["in_house", "vendor"] as const;

/** Add-on services the event wizard offers (SRV-03). */
export const ADD_ON_KINDS = [
  "stage_decoration",
  "entrance_decoration",
  "mandap",
  "return_gifts",
  "invitation_cards",
  "extra_counters",
  "special_arrangements",
] as const;
export type AddOnKind = (typeof ADD_ON_KINDS)[number];
