import type { Text2 } from "@/modules/catalog/dto";
import type { Diet, DishCategoryKey } from "./constants";

/**
 * What visitors and customers may see of a dish. Fields are listed by hand (SEC-03): what a dish costs
 * the business is not here and must never be added. Surcharges come with the public pricing config.
 */
export interface PublicDish {
  id: string;
  slug: string;
  name: Text2;
  description: Text2;
  /** Not in the category list when the owner hides that category; such a dish can be named, not browsed. */
  categoryId: string;
  diet: Diet;
  premium: boolean;
  liveCounter: boolean;
  imageUrl: string | null;
  /** Suggested by the owner for "Replace" */
  alternativeIds: string[];
  /** Other spellings to search by */
  keywords: string[];
}

export interface PublicDishCategory {
  id: string;
  slug: string;
  name: Text2;
  /** The drawing to use while a dish has no photo; null for categories the owner added. */
  illustrationKey: DishCategoryKey | null;
}

export interface PublicDishes {
  categories: PublicDishCategory[];
  dishes: PublicDish[];
}

/** A dish that a saved menu still holds but nobody can order any more. */
export interface GoneDish {
  id: string;
  name: Text2;
  categoryId: string;
  alternativeIds: string[];
}