import { type Bp, percentOf, roundToRupee, type Paise } from "../money";
import { MAX_PRICE_PAISE } from "./types";

/**
 * A price raised or lowered by a percentage, in whole rupees, for the owner's "change all by %". An
 * empty price stays empty. null for a result that nobody could have typed (below 0 or too large).
 */
export function adjustPrice(paise: Paise | null, bp: Bp): Paise | null {
  if (paise === null) return null;
  const next = roundToRupee(paise + percentOf(paise, bp)).total;
  return next >= 0 && next <= MAX_PRICE_PAISE ? next : null;
}
