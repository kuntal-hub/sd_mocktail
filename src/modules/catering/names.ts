import type { CateringType, ComponentKey, ComponentMode } from "@/core/pricing";
import en from "../../../messages/en/pricing.json";

/** Names for the owner's screens and the change log, which are English only. Customers get translations. */
export const TYPE_NAMES: Record<CateringType, string> = en.cateringTypes;
export const COMPONENT_NAMES: Record<ComponentKey, string> = en.components;
export const LINE_NAMES = en.lines;
export const MODE_NAMES: Record<ComponentMode, string> = {
  included: "Included",
  optional: "Optional extra",
  not_offered: "Not offered",
};
