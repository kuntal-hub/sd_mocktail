import type { EventBudget } from "@/core/event-budget";
import type { CateringType, ComponentKey, PriceLine, PriceResult, SelectedSlot } from "@/core/pricing";
import type { Text2 } from "@/modules/catalog/dto";

/**
 * What an enquiry from a builder keeps besides the fields of the quick quote: the whole plan with the
 * names and prices of that day (BME-06, D-251). It is written once and never changed. Prices are the
 * ones the customer saw; nothing here may hold a cost. `Text2` names are copied, so a later change of
 * the catalogue does not rewrite what was asked.
 */
export interface RequestedPlan {
  setting: "indoor" | "outdoor" | "both" | null;
  diet: "veg" | "nonveg" | "both" | null;
  startTime: string | null;
  endTime: string | null;
  zone: Text2 | null;
  catering: { type: CateringType; menu: { title: Text2; places: Text2[][] }[]; components: { key: ComponentKey; qty: number | null }[] } | null;
  services: { name: Text2; variant: Text2 | null; qty: number | null }[];
  /** Wanted, but left to the talk with the owner */
  undecided: Text2[];
  package: { packageId: string; name: Text2; revision: number } | null;
  budget: EventBudget | null;
  price: Pick<PriceResult, "status" | "totalPaise"> & {
    configVersion: string;
    lines: Pick<PriceLine, "id" | "kind" | "name" | "component" | "amountPaise" | "qty" | "unitPaise">[];
  };
  /** The same choices as ids: a quotation starts from them. */
  choices: {
    cateringType: CateringType | "";
    menu: SelectedSlot[];
    components: { key: ComponentKey; qty: number | null }[];
    services: { serviceId: string; ruleId: string; qty: number | null }[];
  };
}
