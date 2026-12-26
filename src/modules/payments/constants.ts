export const PAYMENT_KINDS = ["advance", "partial", "final", "due", "tasting"] as const;
export type PaymentKind = (typeof PAYMENT_KINDS)[number];

/** For the owner panel, which is in English. */
export const PAYMENT_KIND_LABELS: Readonly<Record<PaymentKind, string>> = {
  advance: "Advance",
  partial: "Part payment",
  final: "Final payment",
  due: "Money still due",
  tasting: "Food tasting",
};
/** What the owner may choose when writing down a payment. A tasting is paid on its own screen, which also knows whether it counts towards the bill. */
export const RECORDABLE_KINDS = ["advance", "partial", "final", "due"] as const satisfies readonly PaymentKind[];

/** Why money goes back (PAY-06). */
export const REFUND_KINDS = ["cancellation", "price_reduction", "overpayment"] as const;
export type RefundKind = (typeof REFUND_KINDS)[number];

export const REFUND_KIND_LABELS: Readonly<Record<RefundKind, string>> = {
  cancellation: "Refund after cancelling",
  price_reduction: "Price reduction",
  overpayment: "Overpayment returned",
};

export type PaymentStatus = "awaiting_verification" | "verified" | "rejected" | "void";

/** So many unchecked payments a customer can have waiting on one booking. */
export const MAX_WAITING_PER_BOOKING = 5;

export const PAYMENT_VIEWS = ["check", "due", "all", "vendors"] as const;
export type PaymentView = (typeof PAYMENT_VIEWS)[number];

type State = { type: "payment" | "refund"; status: PaymentStatus };
/** Sent in by a customer and not checked yet. */
export const isWaiting = (p: State) => p.type === "payment" && p.status === "awaiting_verification";
/** Rejected and void rows stay readable but count nowhere. */
export const isOff = (p: Pick<State, "status">) => p.status === "void" || p.status === "rejected";
export const paymentName = (p: { kind: PaymentKind | null; refundKind: RefundKind | null }) => (p.refundKind ? REFUND_KIND_LABELS[p.refundKind] : PAYMENT_KIND_LABELS[p.kind ?? "partial"]);
