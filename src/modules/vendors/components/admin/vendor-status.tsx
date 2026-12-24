import { StatusPill, type StatusTone } from "@/components/ui/badge";
import type { VendorStatus } from "@/core/service-types";

export const VENDOR_STATUS_LABELS: Record<VendorStatus, string> = {
  pending: "To approve",
  approved: "Approved",
  rejected: "Rejected",
  suspended: "Suspended",
};
const TONES: Record<VendorStatus, StatusTone> = {
  pending: "pending",
  approved: "success",
  rejected: "danger",
  suspended: "warning",
};

export function VendorStatusPill({ status }: { status: VendorStatus }) {
  return <StatusPill tone={TONES[status]}>{VENDOR_STATUS_LABELS[status]}</StatusPill>;
}
