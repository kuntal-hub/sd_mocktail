/** What a payment to a vendor is (PAY-07). What is still due is worked out, never stored. */
export const VENDOR_PAYMENT_KINDS = ["advance", "partial", "final"] as const;
export type VendorPaymentKind = (typeof VENDOR_PAYMENT_KINDS)[number];

/** `return`: the vendor gave money back, for example after a cancellation. */
export const VENDOR_MONEY_TYPES = ["payment", "return"] as const;
export type VendorMoneyType = (typeof VENDOR_MONEY_TYPES)[number];

/** For the owner panel, which is in English. Vendors read theirs from messages/. */
export const VENDOR_PAYMENT_KIND_LABELS: Readonly<Record<VendorPaymentKind, string>> = {
  advance: "Advance",
  partial: "Part payment",
  final: "Final payment",
};
