import { StatusPill } from "@/components/ui/badge";
import type { ExpensePaymentStatus } from "@/core/finance";

const LABELS = { paid: "Paid", part_paid: "Part paid", unpaid: "Not paid yet" } as const;
const TONES = { paid: "success", part_paid: "warning", unpaid: "pending" } as const;

export function ExpenseStatusPill({ status, paymentStatus }: { status: "active" | "void"; paymentStatus: ExpensePaymentStatus }) {
  if (status === "void") return <StatusPill tone="danger">Void</StatusPill>;
  return <StatusPill tone={TONES[paymentStatus]}>{LABELS[paymentStatus]}</StatusPill>;
}
