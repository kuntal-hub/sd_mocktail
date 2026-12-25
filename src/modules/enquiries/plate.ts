/**
 * The dishes of "Build your plate" on the home page (LP-04). They come from the client's own sample
 * menu in requirements.md. Phase 5 replaces this list with the dish catalogue and its real rates.
 * Safe for the browser. Names are in messages: `site.home.plate.dishes.*`.
 */
export const PLATE_DISHES = [
  { key: "fuchka", group: "start" },
  { key: "reshmi", group: "start" },
  { key: "babycorn", group: "start" },
  { key: "radhaballabhi", group: "main" },
  { key: "pulao", group: "main" },
  { key: "rice", group: "main" },
  { key: "chana", group: "main" },
  { key: "katla", group: "main" },
  { key: "kosha", group: "main" },
  { key: "paneer", group: "main" },
  { key: "chutney", group: "sweet" },
  { key: "papad", group: "sweet" },
  { key: "rosogolla", group: "sweet" },
  { key: "doi", group: "sweet" },
] as const;
export type PlateDish = (typeof PLATE_DISHES)[number]["key"];
export const PLATE_KEYS = PLATE_DISHES.map((d) => d.key) as [PlateDish, ...PlateDish[]];
