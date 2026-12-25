/** How money changed hands, for every money record: payments, expenses, partners (PAY-01, EXP-02). */
export const PAYMENT_METHODS = ["cash", "upi", "bank_transfer", "other"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABELS: Readonly<Record<PaymentMethod, string>> = {
  cash: "Cash",
  upi: "UPI",
  bank_transfer: "Bank transfer",
  other: "Other",
};
