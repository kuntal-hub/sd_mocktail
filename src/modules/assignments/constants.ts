import { SERVICE_KEYS, type ServiceKey } from "@/core/service-types";
import type { AssignmentStatus } from "@/core/workflow";

/** The vendor service behind a category. A category the owner added themselves counts as "custom". */
export const workKey = (category: string): ServiceKey => SERVICE_KEYS.find((k) => k === category) ?? "custom";

/** What a vendor reports on the way (VEN-09). Customers see the steps, never the vendor's own words. */
export const TRACKER_STEPS = ["vendor_arrived", "decoration_completed", "catering_ready", "photographer_arrived", "food_service_started", "event_completed", "progress_note"] as const;
export type TrackerStep = (typeof TRACKER_STEPS)[number];

/** Steps that make sense only for some services; the others are for everyone. */
const ONLY_FOR: Partial<Record<TrackerStep, readonly string[]>> = {
  decoration_completed: ["decoration", "flower-decoration", "lighting", "tent-furniture"],
  catering_ready: ["catering", "mocktail-beverage"],
  food_service_started: ["catering", "mocktail-beverage", "hospitality-staff"],
  photographer_arrived: ["photography-videography"],
};
export const stepsFor = (serviceKeys: readonly string[]): TrackerStep[] =>
  TRACKER_STEPS.filter((s) => s !== "event_completed" && (!ONLY_FOR[s] || ONLY_FOR[s].some((key) => serviceKeys.includes(key))));

/** While the job runs. After "finished" the vendor adds nothing more. */
export const REPORTABLE: ReadonlySet<AssignmentStatus> = new Set(["assigned", "preparing", "in_progress"]);

/** For the owner panel, which is in English. */
export const TRACKER_STEP_LABELS: Readonly<Record<TrackerStep, string>> = {
  vendor_arrived: "Arrived",
  decoration_completed: "Decoration is ready",
  catering_ready: "Food is ready",
  photographer_arrived: "Photographer is there",
  food_service_started: "Serving has started",
  event_completed: "Work finished",
  progress_note: "Note",
};

export const MAX_QUOTE_ROWS = 20;
export const MAX_VENDORS_ASKED = 10;
export const MAX_WORK_PHOTOS = 20;
