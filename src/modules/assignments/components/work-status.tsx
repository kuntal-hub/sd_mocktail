import type * as React from "react";
import { StatusPill, type StatusTone } from "@/components/ui/badge";
import type { AssignmentStatus } from "@/core/workflow";

export const WORK_TONES: Readonly<Record<AssignmentStatus, StatusTone>> = {
  requested: "pending",
  accepted: "info",
  rejected: "neutral",
  quote_submitted: "pending",
  quote_approved: "success",
  quote_declined: "danger",
  assigned: "success",
  preparing: "success",
  in_progress: "success",
  completed: "neutral",
  cancelled: "danger",
};

export const WorkStatus = ({ status, children }: { status: AssignmentStatus; children: React.ReactNode }) => (
  <StatusPill tone={WORK_TONES[status]}>{children}</StatusPill>
);
