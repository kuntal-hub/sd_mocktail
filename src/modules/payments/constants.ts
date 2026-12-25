export const PAYMENT_KINDS = ["advance", "partial", "final", "due", "tasting"] as const;
export type PaymentKind = (typeof PAYMENT_KINDS)[number];

/** For the owner panel, which is in English. "Tasting" joins with the tasting screens of a later phase. */
export const PAYMENT_KIND_LABELS: Readonly<Record<PaymentKind, string>> = {
  advance: "Advance",
  partial: "Part payment",
  final: "Final payment",
  due: "Money still due",
  tasting: "Food tasting",
};
/** What the owner may choose when writing down a payment. */
export const RECORDABLE_KINDS = ["advance", "partial", "final", "due"] as const satisfies readonly PaymentKind[];
