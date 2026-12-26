import { ANY_ITEMS } from "@/core/pricing";
import type { CateringRatesForm } from "@/modules/catering/schema";

/**
 * The made-up rates of requirements §9.7, for tests only: Food Only by menu size, less for more
 * guests; Food + Serving ₹80 more and Complete ₹150 more; Serving Only by guests alone.
 */
export function withTestRates(form: CateringRatesForm): CateringRatesForm {
  const food = (minItems: number) => [300, 400, 500, 600, 700][[1, 7, 11, 15, 19].findLastIndex((from) => minItems >= from)]!;
  const less = (minGuests: number) => (minGuests >= 500 ? 40 : minGuests >= 200 ? 20 : 0);
  const serving = (minGuests: number) => (minGuests >= 500 ? 70 : minGuests >= 200 ? 80 : 90);
  const cells = (price: (items: number, guests: number) => number) =>
    form.itemSlabs.flatMap((i) =>
      form.guestSlabs.map((g) => ({
        itemSlabKey: i.key,
        guestSlabKey: g.key,
        price: String(price(Number(i.min), Number(g.min))),
        cost: "",
      })),
    );
  return {
    ...form,
    cells: {
      ...form.cells,
      FOOD_ONLY: cells((i, g) => food(i) - less(g)),
      FOOD_SERVING: cells((i, g) => food(i) + 80 - less(g)),
      COMPLETE: cells((i, g) => food(i) + 150 - less(g)),
      SERVING_ONLY: form.guestSlabs.map((g) => ({
        itemSlabKey: ANY_ITEMS,
        guestSlabKey: g.key,
        price: String(serving(Number(g.min))),
        cost: "",
      })),
    },
  };
}
