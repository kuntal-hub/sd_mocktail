/**
 * The dishes of "Build your plate" on the home page (LP-04): the ones with a drawing on the thali.
 * `slug` finds the dish in the owner's catalogue; one that is not offered there is left out (D-202).
 * Safe for the browser. The quote form names them from messages: `site.home.plate.dishes.*`.
 */
export const PLATE_DISHES = [
  { key: "fuchka", slug: "fuchka", group: "start" },
  { key: "reshmi", slug: "chicken-reshmi-kebab", group: "start" },
  { key: "babycorn", slug: "chilli-baby-corn", group: "start" },
  { key: "radhaballabhi", slug: "radhaballabhi", group: "main" },
  { key: "pulao", slug: "basanti-pulao", group: "main" },
  { key: "rice", slug: "white-rice", group: "main" },
  { key: "chana", slug: "chana-masala", group: "main" },
  { key: "katla", slug: "doi-katla", group: "main" },
  { key: "kosha", slug: "mutton-kosha", group: "main" },
  { key: "paneer", slug: "paneer", group: "main" },
  { key: "chutney", slug: "khejur-chutney", group: "sweet" },
  { key: "papad", slug: "papad", group: "sweet" },
  { key: "rosogolla", slug: "nolen-gurer-rosogolla", group: "sweet" },
  { key: "doi", slug: "mishti-doi", group: "sweet" },
] as const;
export type PlateDish = (typeof PLATE_DISHES)[number]["key"];
export const PLATE_KEYS = PLATE_DISHES.map((d) => d.key) as [PlateDish, ...PlateDish[]];
