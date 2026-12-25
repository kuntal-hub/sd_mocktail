import { formatINR } from "@/core/money";
import type { IssueCode, PriceHint } from "@/core/pricing";

/** What stops a price from being final, in the owner's words. */
export const ISSUE_TEXT: Record<IssueCode, string> = {
  NOTHING_SELECTED: "Nothing is chosen yet.",
  EMPTY_MENU: "The menu is empty.",
  INVALID_GUESTS: "Enter a whole number of guests, from 1.",
  INVALID_QUANTITY: "Enter a whole number, from 1.",
  BELOW_MINIMUM: "This is less than the lowest number you allow.",
  ABOVE_MAXIMUM: "This is more than the highest number you allow.",
  TYPE_NOT_OFFERED: "This catering type is not offered.",
  COMPONENT_NOT_OFFERED: "This extra is not offered with this type.",
  ITEM_UNAVAILABLE: "Something here is archived, hidden or not available.",
  NOT_ON_THIS_DATE: "This price does not apply on that day.",
  REQUIRED_SERVICE: "This service belongs to the package and cannot be left out.",
};

export function hintText(hint: PriceHint): string {
  if (hint.kind === "ITEMS_LEFT") return `${hint.count} more ${hint.count === 1 ? "item keeps" : "items keep"} the same rate.`;
  if (hint.kind === "SLAB_FULL") {
    const next = hint.nextRatePaise === null ? "on request" : `${formatINR(hint.nextRatePaise)} per plate`;
    return `One more item moves to the next range: ${next}.`;
  }
  return `${hint.moreGuests} more guests bring the rate down to ${formatINR(hint.ratePaise)} per plate, and the whole meal costs less.`;
}
