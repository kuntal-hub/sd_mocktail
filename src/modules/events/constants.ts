/** What a plan started as (D-023). Phase 5 makes `package` and `catering`; the wizard and services follow. */
export const EVENT_KINDS = ["wizard", "package", "catering", "single_service"] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

export const EVENT_STATUSES = ["draft", "submitted", "booked", "archived"] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];
