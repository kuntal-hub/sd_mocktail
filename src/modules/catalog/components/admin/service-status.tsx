import { StatusPill, type StatusTone } from "@/components/ui/badge";
import type { ServiceStatus } from "../../constants";

export const SERVICE_STATUS_LABELS: Record<ServiceStatus, string> = { active: "Shown", draft: "Draft", archived: "Archived" };
const TONES: Record<ServiceStatus, StatusTone> = { active: "success", draft: "pending", archived: "neutral" };

export const ServiceStatusPill = ({ status }: { status: ServiceStatus }) => (
  <StatusPill tone={TONES[status]}>{SERVICE_STATUS_LABELS[status]}</StatusPill>
);
