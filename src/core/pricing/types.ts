import type { LocalDate } from "../dates";
import type { Bp, Paise } from "../money";

/**
 * The central pricing engine's vocabulary (requirements §9). Configuration and selection go in, a
 * breakdown comes out; nothing here reads a database, a clock or a browser.
 *
 * Nothing in this file may hold a cost: this configuration is sent to browsers. The owner's costs use
 * the same shapes with cost amounts in place of prices and never leave the server (cost.ts).
 */

export const CATERING_TYPES = ["FOOD_ONLY", "SERVING_ONLY", "FOOD_SERVING", "COMPLETE"] as const;
export type CateringType = (typeof CATERING_TYPES)[number];

export const COMPONENT_KEYS = [
  "serving_staff",
  "buffet_setup",
  "buffet_management",
  "plate_distribution",
  "water_service",
  "table_service",
  "utensils_crockery",
  "transport",
  "cleanup",
  "additional_counters",
  "catering_management",
] as const;
export type ComponentKey = (typeof COMPONENT_KEYS)[number];

/** Work done by serving people. In Food Only none of it can be part of the rate (§9.3). */
export const SERVING_COMPONENTS: readonly ComponentKey[] = [
  "serving_staff",
  "buffet_management",
  "plate_distribution",
  "water_service",
  "table_service",
];

export const COMPONENT_MODES = ["included", "optional", "not_offered"] as const;
export type ComponentMode = (typeof COMPONENT_MODES)[number];

export const RULE_TYPES = [
  "FIXED",
  "PER_PERSON",
  "PER_PLATE",
  "PER_UNIT",
  "PER_HOUR",
  "PER_DAY",
  "PER_TRIP",
  "QUANTITY_TIERS",
  "GUEST_TIERS",
  "PER_N_GUESTS",
  "CUSTOM",
  "ON_REQUEST",
] as const;
export type RuleType = (typeof RULE_TYPES)[number];

/** What one price counts, for the words after an amount ("per person"). FIXED needs no words. */
export type PriceUnit = "FIXED" | "PER_PERSON" | "PER_PLATE" | "PER_UNIT" | "PER_HOUR" | "PER_DAY" | "PER_TRIP";

/** Rule types whose amount depends on a quantity the customer chooses. */
export const QUANTITY_RULE_TYPES: readonly RuleType[] = ["PER_UNIT", "PER_HOUR", "PER_DAY", "PER_TRIP", "QUANTITY_TIERS"];

/** Largest guest count or quantity the engine accepts; with it no amount can leave the safe range. */
export const MAX_COUNT = 100_000;
/** Largest single price the owner may enter: ₹1 crore. */
export const MAX_PRICE_PAISE: Paise = 1_000_000_000;

export interface Name {
  en: string;
  bn: string;
}

/** A range of counts, both ends included; `max: null` means "and more". */
export interface Slab {
  key: string;
  min: number;
  max: number | null;
}

/** The special item slab "any item count" (§9.2). */
export const ANY_ITEMS = "ANY";

export interface RateCell {
  /** an item slab's key, or ANY_ITEMS */
  itemSlabKey: string;
  guestSlabKey: string;
  /** null = not entered yet: Price on Request */
  sellingPaise: Paise | null;
}

export interface PriceTier {
  min: number;
  max: number | null;
  sellingPaise: Paise | null;
}

/** How something is charged (SRV-04 to SRV-06). `null` prices are missing, never 0. */
export interface PriceRule {
  type: RuleType;
  sellingPaise: Paise | null;
  /** A fixed extra on top, such as delivery. null = there is none. */
  additionalPaise?: Paise | null;
  /** QUANTITY_TIERS: price for each piece. GUEST_TIERS: one price for the whole event. */
  tiers?: readonly PriceTier[];
  /** PER_N_GUESTS: one per this many guests, rounded up */
  perNGuests?: number | null;
  minQty?: number | null;
  maxQty?: number | null;
  minChargePaise?: Paise | null;
  /** The event dates the rule is for, both included. */
  validFrom?: LocalDate | null;
  validTo?: LocalDate | null;
}

export interface CateringTypeConfig {
  enabled: boolean;
  /** FOOD_SERVING only: is serving part of the plate rate, or its own charge? */
  servingMode: "included" | "separate";
  cells: readonly RateCell[];
  components: Record<ComponentKey, { mode: ComponentMode; rule: PriceRule }>;
}

export interface CateringConfig {
  itemSlabs: readonly Slab[];
  guestSlabs: readonly Slab[];
  types: Record<CateringType, CateringTypeConfig>;
}

export interface PricingDish {
  id: string;
  name: Name;
  premium: boolean;
  /** Per plate, premium dishes only. null = Price on Request, 0 = included. */
  surchargePaise: Paise | null;
  countsTowardSlab: boolean;
  /** Set for live counters: they are charged through this rule and never add a surcharge (D-031). */
  counterRule: PriceRule | null;
}

export interface PricingServiceRule extends PriceRule {
  id: string;
  name: Name;
  isDefault: boolean;
  additionalLabel?: Name | null;
}

export interface PricingService {
  id: string;
  name: Name;
  rules: readonly PricingServiceRule[];
}

export interface PricingZone {
  id: string;
  name: Name;
  /** null = transport to this zone is Price on Request */
  transportRule: PriceRule | null;
}

export interface Discount {
  id: string;
  name: Name;
  kind: "percent" | "fixed";
  valueBp: Bp | null;
  valuePaise: Paise | null;
  capPaise: Paise | null;
  minOrderPaise: Paise | null;
  /** The days on which the offer runs (compared with today, not with the event date). */
  validFrom: LocalDate | null;
  validTo: LocalDate | null;
  /** empty = every event type */
  eventTypeIds: readonly string[];
}

export interface TaxConfig {
  enabled: boolean;
  rateBp: Bp;
  pricesIncludeTax: boolean;
  label: Name;
}

export interface PricingConfig {
  /** For example "C12.P340" (D-017). Every result carries it. */
  version: string;
  catering: CateringConfig;
  dishes: Record<string, PricingDish>;
  services: Record<string, PricingService>;
  zones: Record<string, PricingZone>;
  /** Automatic offers only; the engine applies the best one. */
  discounts: readonly Discount[];
  tax: TaxConfig;
}

// --- Selection: what a person chose. Comes from browsers, so it never contains an amount. ---

export interface SelectedSlot {
  key: string;
  rule: "single" | "choose_one" | "alternatives";
  /** The chosen dish, or for "alternatives" every dish that is served. */
  dishIds: readonly string[];
}

export interface CateringSelection {
  type: CateringType;
  guests: number;
  menu: readonly SelectedSlot[];
  /** Optional extras the customer added. */
  components?: readonly { key: ComponentKey; qty?: number }[];
}

export interface SelectedService {
  serviceId: string;
  /** Left out: the service's default price. */
  ruleId?: string;
  /** Pieces, hours, days or trips; for per-person prices the number of people if not all guests. */
  qty?: number;
}

export interface PricingSelection {
  guests: number;
  /** The day the price is calculated, in Kolkata. The server always sets its own. */
  today: LocalDate;
  eventDate?: LocalDate | null;
  eventTypeId?: string | null;
  catering?: CateringSelection | null;
  services?: readonly SelectedService[];
  zoneId?: string | null;
}

/** Only for quotations written by the owner; never accept these from a customer's browser. */
export interface OwnerAdjustments {
  lines?: readonly { id: string; name: Name; amountPaise: Paise | null }[];
  discount?: { name: Name; kind: "percent" | "fixed"; valueBp?: Bp | null; valuePaise?: Paise | null } | null;
  /** Leave the automatic offer out. */
  noAutomaticDiscount?: boolean;
}

// --- Result ---

export type LineKind =
  | "food"
  | "premium"
  | "serving"
  | "component"
  | "counter"
  | "service"
  | "service_extra"
  | "transport"
  | "owner_line"
  | "discount"
  | "owner_discount"
  | "tax"
  | "rounding"
  /** Savings larger than the price itself: brings the total up to zero. */
  | "floor"
  // packages (§9.6)
  | "package_base"
  | "package_menu"
  | "package_premium"
  | "package_type"
  | "package_guests"
  | "package_added"
  | "package_removed"
  | "package_quantity";

export interface PriceLine {
  id: string;
  kind: LineKind;
  /** The dish, service, zone or offer. Lines without a name are worded by their `kind`. */
  name: Name | null;
  component: ComponentKey | null;
  /** null = Price on Request */
  amountPaise: Paise | null;
  /** How many were charged, and for how much each, when that explains the amount. */
  qty: number | null;
  unitPaise: Paise | null;
  /** The minimum charge was used instead of price × quantity. */
  minimumApplied: boolean;
}

export type IssueCode =
  | "NOTHING_SELECTED"
  | "EMPTY_MENU"
  | "INVALID_GUESTS"
  | "INVALID_QUANTITY"
  | "BELOW_MINIMUM"
  | "ABOVE_MAXIMUM"
  | "TYPE_NOT_OFFERED"
  | "COMPONENT_NOT_OFFERED"
  | "ITEM_UNAVAILABLE"
  | "NOT_ON_THIS_DATE"
  | "REQUIRED_SERVICE";

/** Something the person has to change. A selection with issues can be shown but must not be saved as final. */
export interface PriceIssue {
  code: IssueCode;
  /** the line, dish, service, zone or component id it is about */
  ref: string | null;
  /** the allowed minimum or maximum */
  limit: number | null;
}

export type PriceHint =
  /** "3 more items keep the same rate" */
  | { kind: "ITEMS_LEFT"; count: number }
  /** the next item moves to the next slab */
  | { kind: "SLAB_FULL"; nextRatePaise: Paise | null }
  /** a few more guests reach a slab where the whole meal costs less than now */
  | { kind: "MORE_GUESTS_CHEAPER"; moreGuests: number; ratePaise: Paise };

export interface CateringSummary {
  type: CateringType;
  guests: number;
  itemCount: number;
  premiumCount: number;
  itemSlab: Slab | null;
  guestSlab: Slab | null;
  /** From the rate table, without surcharges. */
  tableRatePaise: Paise | null;
  /** Rate plus surcharges. null while any of them is missing. */
  perPlatePaise: Paise | null;
  /** 0 for Serving Only. null while the rate or a surcharge is missing. */
  foodSubtotalPaise: Paise | null;
  serving: "none" | "included" | "charged";
}

export interface PriceResult {
  status: "PRICED" | "PARTIAL" | "ON_REQUEST";
  version: string;
  /** Known amounts add up exactly to `totalPaise`. */
  lines: PriceLine[];
  /** null only for ON_REQUEST. For PARTIAL: the known part. */
  totalPaise: Paise | null;
  catering: CateringSummary | null;
  /** Parts of the catering that the plate rate covers. */
  included: ComponentKey[];
  /** Tax contained in the prices, for "Includes GST of …"; charged tax is a line instead. */
  includedTaxPaise: Paise | null;
  issues: PriceIssue[];
  hints: PriceHint[];
}

// --- Packages (§9.6) ---

export interface PackageService extends SelectedService {
  required: boolean;
}

export interface PackageForPricing {
  id: string;
  basePricePaise: Paise | null;
  base: { catering: CateringSelection; services: readonly PackageService[] };
  /** Special rate per plate minus the engine's rate at the base set (D-033); 0 without a special rate. */
  perPlateOffsetPaise: Paise;
  /** Offers attached to this package. Business-wide offers do not apply to packages. */
  discounts: readonly Discount[];
}
