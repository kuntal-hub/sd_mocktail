import type { LocalDate } from "@/core/dates";
import type { PriceIssue } from "@/core/pricing";
import type { PlanDraft } from "@/modules/menus/draft";
import type { EventKind } from "./constants";

/** What a request needs before it can be sent. The browser shows it, the server insists on it. */
export type Missing = "eventType" | "guests" | "place" | "date" | "times" | "services" | "choices";

/**
 * A price is never needed (§8 "Missing price is never an error"), and neither is the date: many families
 * ask before it is fixed. `choices`: something in the plan cannot be had as it is; the issues say what.
 */
export function missingToSend(
  kind: EventKind,
  draft: PlanDraft,
  issues: readonly Pick<PriceIssue, "code">[],
  today: LocalDate,
): Missing[] {
  const wantsNothing = kind === "wizard" && draft.categoryIds.length === 0 && draft.services.length === 0;
  // An event may leave the menu or a service to the talk with the owner; then there is simply no price yet.
  const open = kind === "wizard" || kind === "single_service" ? ["INVALID_GUESTS", "NOTHING_SELECTED"] : ["INVALID_GUESTS"];
  return [
    ...(draft.eventTypeId ? [] : ["eventType" as const]),
    ...(draft.eventDate !== "" && draft.eventDate < today ? ["date" as const] : []),
    ...(Boolean(draft.startTime) === Boolean(draft.endTime) ? [] : ["times" as const]),
    ...(draft.place || draft.venue ? [] : ["place" as const]),
    ...(draft.guests > 0 ? [] : ["guests" as const]),
    ...(wantsNothing ? ["services" as const] : []),
    ...(issues.some((i) => !open.includes(i.code)) ? ["choices" as const] : []),
  ];
}
