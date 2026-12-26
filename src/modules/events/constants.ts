/** What a plan started as (D-023). */
export const EVENT_KINDS = ["wizard", "package", "catering", "single_service"] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

/** Where each kind of draft is changed. */
export const PLAN_PATHS: Readonly<Record<EventKind, string>> = {
  wizard: "/build/event/",
  single_service: "/build/service/draft/",
  catering: "/build/catering/",
  package: "/build/package/draft/",
};

export const EVENT_STATUSES = ["draft", "submitted", "booked", "archived"] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];
