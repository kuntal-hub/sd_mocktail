/** Which way the money goes (IMP-06): to an agent or referrer, or to us from a vendor. */
export const COMMISSION_DIRECTIONS = ["payable", "receivable"] as const;
export type CommissionDirection = (typeof COMMISSION_DIRECTIONS)[number];

export const COMMISSION_DIRECTION_LABELS: Readonly<Record<CommissionDirection, string>> = {
  payable: "You pay it",
  receivable: "You receive it",
};

export const COMMISSION_VIEWS = ["due", "paid", "void"] as const;
export type CommissionView = (typeof COMMISSION_VIEWS)[number];
