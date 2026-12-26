import { StatusPill, type StatusTone } from "@/components/ui/badge";
import type { PackageCategory, PackagePart, PackageStatus } from "../../constants";

/* Words of the owner panel, which is English only (D-046). */

export const CATEGORY_NAMES: Record<PackageCategory, string> = {
  basic: "Basic",
  classic: "Classic",
  premium: "Premium",
  luxury: "Luxury",
  custom: "Custom",
};

export const PACKAGE_STATUS_LABELS: Record<PackageStatus, string> = {
  active: "On the website",
  draft: "Draft",
  inactive: "Hidden",
  archived: "Archived",
};
const TONES: Record<PackageStatus, StatusTone> = { active: "success", draft: "pending", inactive: "neutral", archived: "neutral" };

export const PackageStatusPill = ({ status }: { status: PackageStatus }) => (
  <StatusPill tone={TONES[status]}>{PACKAGE_STATUS_LABELS[status]}</StatusPill>
);

export const PART_NAMES: Record<PackagePart, { label: string; help: string }> = {
  menu: { label: "Dishes", help: "Add, remove and replace dishes. Without this, only the “chooses one” places stay open." },
  premium: { label: "Premium dishes", help: "Add premium dishes that are not in the package." },
  cateringType: { label: "Catering type", help: "For example food only instead of complete catering." },
  guests: { label: "Number of guests", help: "Between the lowest and highest number you set." },
  services: { label: "Services and catering extras", help: "Add and remove services, serving staff, utensils and buffet setup." },
  decorationTheme: { label: "Decoration theme", help: "Choose another theme for the decoration." },
};
