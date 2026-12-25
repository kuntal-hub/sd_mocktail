import type { EventTypeKey } from "@/components/brand/illustrations/event-types";
import type { PriceView } from "@/components/ui/price/price-display";
import type { PriceUnit } from "@/core/pricing/types";
import type { ServiceKey } from "@/core/service-types";
import type { AddOnKind } from "./constants";

/**
 * What visitors, customers and vendors may see of the catalogue. Fields are listed by hand (SEC-03):
 * internal costs, vendor rates and who does the work are not here and must never be added.
 */

/** Text in both languages, ready to show with `text[locale]`: Bengali already falls back to English. */
export interface Text2 {
  en: string;
  bn: string;
}

export const text2 = (value: { en?: string | null; bn?: string | null } | null | undefined): Text2 => ({
  en: value?.en ?? "",
  bn: value?.bn || (value?.en ?? ""),
});

export interface PublicSubcategory {
  id: string;
  slug: string;
  name: Text2;
}

export interface PublicCategory extends PublicSubcategory {
  /** One line about the category; "" when the owner wrote none. */
  summary: Text2;
  imageUrl: string | null;
  /** The drawing to use while there is no photo; null for categories the owner added. */
  illustrationKey: ServiceKey | null;
  subcategories: PublicSubcategory[];
}

export type { PriceUnit };

export interface PublicService {
  id: string;
  slug: string;
  category: PublicSubcategory;
  subcategory: PublicSubcategory | null;
  name: Text2;
  description: Text2;
  imageUrl: string | null;
  featured: boolean;
  popular: boolean;
  addOnKind: AddOnKind | null;
  /** Lowest price of the service, or ON_REQUEST. Show it with <FromPrice service={…} />. */
  fromPrice: PriceView;
  fromPriceUnit: PriceUnit;
}

/** One way the service is priced, for the service page. */
export interface PublicServicePrice {
  id: string;
  name: Text2;
  price: PriceView;
  unit: PriceUnit;
  /** The owner's own word for the unit ("table", "vehicle"); "" when none. */
  unitLabel: Text2;
  /** The price depends on the quantity, the guests or an agreement, so show it as "From". */
  startsAt: boolean;
}

export interface PublicServiceDetail extends PublicService {
  details: Text2;
  imageUrls: string[];
  includedItems: Text2[];
  /** Extras that can be added to the service, each with its own price. */
  additionalOptions: PublicServicePrice[];
  availabilityNote: Text2;
  /** Areas the service is limited to; empty means no limit is stated. */
  zones: { slug: string; name: Text2 }[];
  prices: PublicServicePrice[];
}

export interface PublicEventType {
  id: string;
  slug: string;
  name: Text2;
  illustrationKey: EventTypeKey | null;
}
