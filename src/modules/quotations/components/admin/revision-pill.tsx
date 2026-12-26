import { StatusPill, type StatusTone } from "@/components/ui/badge";
import type { RevisionStatus } from "../../document";
import { REVISION_STATUS_LABELS } from "../../labels";

const TONES: Record<RevisionStatus, StatusTone> = {
  draft: "neutral",
  sent: "pending",
  accepted: "success",
  rejected: "danger",
  changes_requested: "warning",
  expired: "danger",
  superseded: "neutral",
  discarded: "neutral",
};

export const RevisionPill = ({ status }: { status: RevisionStatus }) => <StatusPill tone={TONES[status]}>{REVISION_STATUS_LABELS[status]}</StatusPill>;
