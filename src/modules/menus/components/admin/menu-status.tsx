import { StatusPill, type StatusTone } from "@/components/ui/badge";
import type { MenuStatus } from "../../constants";

export const MENU_STATUS_LABELS: Record<MenuStatus, string> = { active: "Offered", draft: "Draft", archived: "Archived" };
const TONES: Record<MenuStatus, StatusTone> = { active: "success", draft: "pending", archived: "neutral" };

export const MenuStatusPill = ({ status }: { status: MenuStatus }) => <StatusPill tone={TONES[status]}>{MENU_STATUS_LABELS[status]}</StatusPill>;
