export const DIETS = ["veg", "nonveg"] as const;
export type Diet = (typeof DIETS)[number];

export const TIERS = ["normal", "premium"] as const;
export type Tier = (typeof TIERS)[number];

/** The 17 food categories of FOOD-02, in menu order. */
export const DISH_CATEGORY_KEYS = [
  "rice",
  "roti-naan",
  "dal",
  "vegetable",
  "fish",
  "chicken",
  "mutton",
  "paneer",
  "starter",
  "salad",
  "chutney",
  "papad",
  "sweet",
  "ice-cream",
  "beverage",
  "live-counter",
  "custom",
] as const;
export type DishCategoryKey = (typeof DISH_CATEGORY_KEYS)[number];
