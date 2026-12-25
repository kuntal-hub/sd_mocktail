import { type Bp, type Paise, sum } from "../money";

export interface EstimatedMargin {
  marginPaise: Paise;
  /** of the revenue; null when there is no revenue */
  marginBp: Bp | null;
}

/**
 * What a quotation would leave over, before it is accepted (QT-04): price without tax minus cost. The
 * real figures of a booking come from bookingFigures(); this one is only for deciding on a price.
 */
export function estimatedMargin(price: { totalPaise: Paise; taxPaise: Paise }, costPaise: Paise): EstimatedMargin {
  const revenue = sum([price.totalPaise, -price.taxPaise]);
  const marginPaise = sum([revenue, -costPaise]);
  return { marginPaise, marginBp: revenue > 0 ? Math.round((marginPaise / revenue) * 10_000) : null };
}