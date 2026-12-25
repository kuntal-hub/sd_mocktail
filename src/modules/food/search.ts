import { searchKey } from "@/lib/sanitize";
import type { PublicDish } from "./dto";

/**
 * Finds dishes by Bengali name, English name or a Latin spelling (MB-01): "kosha mangsho", "koshaa
 * mangso" and কষা all find কষা মাংস. The owner's search keywords are part of the text.
 */

/** Spellings people mix up are written the same way: sh/s, ee/i, oo/u, ph/f, chh/ch, z/j, double letters. */
const latin = (text: string): string =>
  text
    .replace(/chh/g, "ch")
    .replace(/sh/g, "s")
    .replace(/ph/g, "f")
    .replace(/ee/g, "i")
    .replace(/oo/g, "u")
    .replace(/z/g, "j")
    .replace(/([a-z])\1+/g, "$1");

/** Invisible joiners differ between keyboards; punctuation and hyphens separate words. */
const fold = (text: string): string =>
  latin(
    searchKey(text)
      .replace(/[\u200c\u200d]/g, "")
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, " "),
  ).trim();

export interface DishSearch<T> {
  dish: T;
  text: string;
}

/** Prepare once for a list; typing then only compares text. */
export const dishSearch = <T extends Pick<PublicDish, "name" | "keywords">>(dishes: readonly T[]): DishSearch<T>[] =>
  dishes.map((dish) => ({ dish, text: fold([dish.name.en, dish.name.bn, ...dish.keywords].join(" ")) }));

/** Dishes that hold every word, in the order given. An empty search finds all. */
export function findDishes<T>(index: readonly DishSearch<T>[], q: string): T[] {
  const words = fold(q).split(" ").filter(Boolean);
  return index.filter(({ text }) => words.every((word) => text.includes(word))).map(({ dish }) => dish);
}