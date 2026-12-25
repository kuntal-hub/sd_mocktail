import { z } from "zod";
import { isLocalDate, type LocalDate } from "@/core/dates";
import { requestKey } from "@/core/money-form";
import {
  CATERING_TYPES,
  type CateringSelection,
  COMPONENT_KEYS,
  MAX_COUNT,
  type PackageForPricing,
  price,
  pricePackage,
  type PriceResult,
  type PricingConfig,
  type PricingSelection,
} from "@/core/pricing";
import { emptyableText, objectIdString, recordId, requiredText } from "@/core/validation";
import { SLOT_RULES } from "./constants";
import { toSelectedSlots } from "./selection";

/**
 * What a customer is putting together: a menu, a catering booking or their own copy of a package. One
 * shape for all of them, so they share the editor, the price panel, the browser copy and the saving.
 * It never holds an amount: prices come from the engine every time. Safe for browsers.
 */

const key = z.string().regex(/^[a-z][a-z0-9-]{0,40}$/);
const text2Input = (max: number) => z.object({ en: emptyableText(max), bn: emptyableText(max) });
const quantity = z.number().int().min(1).max(MAX_COUNT).nullable();

const slot = z
  .object({
    key,
    rule: z.enum(SLOT_RULES),
    options: z.array(z.object({ menuItemId: objectIdString, isDefault: z.boolean() })).min(1).max(20),
    note: text2Input(200),
  })
  .refine((s) => {
    const chosen = s.options.filter((o) => o.isDefault).length;
    if (new Set(s.options.map((o) => o.menuItemId)).size !== s.options.length) return false;
    if (s.rule === "single") return s.options.length === 1;
    return s.rule === "alternatives" ? chosen >= 1 : chosen === 1;
  });

const sections = z
  .array(z.object({ key, title: z.object({ en: requiredText(80), bn: emptyableText(80) }), slots: z.array(slot).max(60) }))
  .max(20)
  .refine((all) => {
    const keys = all.flatMap((s) => [`section ${s.key}`, ...s.slots.map((x) => x.key)]);
    return new Set(keys).size === keys.length;
  });

const unique = <T>(list: T[], id: (item: T) => string) => new Set(list.map(id)).size === list.length;

export const planDraft = z.object({
  /** What the customer calls it; "" until they give a name. */
  name: emptyableText(80),
  cateringType: z.enum(CATERING_TYPES),
  /** 0 = not given yet; then there is no price. */
  guests: z.number().int().min(0).max(MAX_COUNT),
  sections,
  components: z
    .array(z.object({ key: z.enum(COMPONENT_KEYS), qty: quantity }))
    .max(COMPONENT_KEYS.length)
    .refine((list) => unique(list, (c) => c.key)),
  services: z
    .array(z.object({ serviceId: objectIdString, ruleId: recordId, qty: quantity }))
    .max(40)
    .refine((list) => unique(list, (s) => s.serviceId)),
  eventTypeId: recordId,
  eventDate: z.string().refine((d) => d === "" || isLocalDate(d)),
  zoneId: recordId,
  themeId: recordId,
  /** Special requirements in the customer's own words */
  notes: emptyableText(2000),
  /** The menu template it was started from, if any */
  templateId: recordId,
});
export type PlanDraft = z.output<typeof planDraft>;
export type DraftSection = PlanDraft["sections"][number];
export type DraftSlot = DraftSection["slots"][number];
export type DraftService = PlanDraft["services"][number];

export const emptyDraft = (over: Partial<PlanDraft> = {}): PlanDraft => ({
  name: "",
  cateringType: "COMPLETE",
  guests: 0,
  sections: [],
  components: [],
  services: [],
  eventTypeId: "",
  eventDate: "",
  zoneId: "",
  themeId: "",
  notes: "",
  templateId: "",
  ...over,
});

export const DRAFT_KINDS = ["menu", "catering", "package"] as const;
export type DraftKind = (typeof DRAFT_KINDS)[number];

/** The price as the customer saw it when they saved. Compared with the server's, never stored (PRC-02). */
const shownPrice = z.object({
  status: z.enum(["PRICED", "PARTIAL", "ON_REQUEST"]),
  totalPaise: z.number().int().nullable(),
});

export const draftSaveInput = z.object({
  /** "" for the first save */
  id: recordId,
  /** Made in the browser once per draft: a repeated first save finds the record instead of adding another. */
  draftKey: requestKey,
  /** Counts the changes in the browser; the server answers with the one it saved (D-049). */
  clientRev: z.number().int().positive(),
  version: z.number().int().nonnegative(),
  /** The open page that is editing, so a save whose answer was lost is not taken for someone else's. */
  editorId: requestKey,
  draft: planDraft,
  shown: shownPrice.nullable(),
});
export type DraftSaveInput = z.output<typeof draftSaveInput>;

/** The last price the server worked out for a saved draft; null while the draft is not complete. */
export interface SavedPrice {
  status: PriceResult["status"];
  totalPaise: number | null;
  configVersion: string;
  /** ISO time */
  at: string;
}

export interface DraftSaved {
  id: string;
  version: number;
  clientRev: number;
  price: SavedPrice | null;
  /** The server's price differs from the one on the screen; `config` then holds the prices to go on with. */
  priceChanged: boolean;
  config: PricingConfig | null;
}

/** A saved draft as its owner gets it back. */
export interface DraftRecord {
  id: string;
  version: number;
  clientRev: number;
  draft: PlanDraft;
  /** What it cost when it was last saved */
  price: SavedPrice | null;
}

// --- Prices ---

export const draftCatering = (draft: Pick<PlanDraft, "cateringType" | "guests" | "sections" | "components">): CateringSelection => ({
  type: draft.cateringType,
  guests: draft.guests,
  menu: toSelectedSlots(draft.sections),
  components: draft.components.map((c) => ({ key: c.key, qty: c.qty ?? undefined })),
});

const draftSelection = (draft: PlanDraft, today: LocalDate): PricingSelection => ({
  guests: draft.guests,
  today,
  eventDate: draft.eventDate || null,
  eventTypeId: draft.eventTypeId || null,
  catering: draftCatering(draft),
  services: draft.services.map((s) => ({ serviceId: s.serviceId, ruleId: s.ruleId || undefined, qty: s.qty ?? undefined })),
  zoneId: draft.zoneId || null,
});

/** A package with the numbers of guests it is offered for (PKG-04). */
export type PackageToPrice = PackageForPricing & { minGuests: number | null; maxGuests: number | null };

/** The one way a draft gets its price: the browser for the preview, the server for what is saved (§9.1). */
export function priceDraft(config: PricingConfig, draft: PlanDraft, today: LocalDate, pkg?: PackageToPrice | null): PriceResult {
  const selection = draftSelection(draft, today);
  if (!pkg) return price(config, selection);
  const result = pricePackage(config, pkg, selection);
  const outside: PriceResult["issues"] = [];
  const { guests } = draft;
  if (guests > 0 && pkg.minGuests !== null && guests < pkg.minGuests) outside.push({ code: "BELOW_MINIMUM", ref: GUESTS_REF, limit: pkg.minGuests });
  if (pkg.maxGuests !== null && guests > pkg.maxGuests) outside.push({ code: "ABOVE_MAXIMUM", ref: GUESTS_REF, limit: pkg.maxGuests });
  return outside.length > 0 ? { ...result, issues: [...result.issues, ...outside] } : result;
}
/** An issue about the number of guests names no dish or service. */
export const GUESTS_REF = "guests";

/** Counts of dishes, also while the number of guests is not known yet. */
export const draftCounts = (config: PricingConfig, draft: PlanDraft, today: LocalDate) =>
  price(config, { ...draftSelection({ ...draft, guests: draft.guests || 1 }, today), services: [] }).catering;

/** A draft with something missing has no price to remember (`issues` say what). */
export const savedPrice = (result: PriceResult, at: Date): SavedPrice | null =>
  result.issues.length > 0
    ? null
    : { status: result.status, totalPaise: result.totalPaise, configVersion: result.version, at: at.toISOString() };

export const samePrice = (a: Pick<PriceResult, "status" | "totalPaise">, b: Pick<PriceResult, "status" | "totalPaise">) =>
  a.status === b.status && a.totalPaise === b.totalPaise;