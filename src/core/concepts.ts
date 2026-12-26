/**
 * Ideas for the look of an event (§14.1). Written by the customer with the planner, or with the help
 * of an outside service; from then on both are the same thing. Pure functions, safe for the browser.
 */
export const CONCEPT_SOURCES = ["planner", "assisted"] as const;
export type ConceptSource = (typeof CONCEPT_SOURCES)[number];

export const CONCEPT_SETTINGS = ["", "indoor", "outdoor", "both"] as const;
export type ConceptSetting = (typeof CONCEPT_SETTINGS)[number];

export const CONCEPT_LIMITS = { perCustomer: 30, name: 80, story: 1200, colours: 5, colourName: 40, area: 500, menuMood: 500, services: 12, wishes: 600 } as const;

const DIGIT = "[\\d\u09E6-\u09EF]";
const PRICE = new RegExp(
  `(?:₹|\\$|€|£|\\brs\\.?|\\binr\\b)\\s*${DIGIT}|${DIGIT}[\\d\u09E6-\u09EF,.]*\\s*(?:/-|rupees?\\b|rs\\b|inr\\b|lakhs?\\b|crores?\\b|টাকা|লাখ|লক্ষ|কোটি)`,
  "i",
);
/** Prices come only from the pricing engine, so a text from outside that names one is not used. */
export const mentionsPrice = (text: string): boolean => PRICE.test(text);

const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/gu;
const LINK = /(?:https?:\/\/|www\.)\S+/giu;
/** Eight digits or more with only spaces, dots, brackets or dashes between them: a phone number, not a budget. */
const PHONE = new RegExp(`\\+?${DIGIT}(?:[\\s().-]{0,2}${DIGIT}){7,}`, "gu");
const escape = (text: string) => text.replace(/[\\^$.*+?()[\]{}|/-]/g, "\\$&");

/** Takes out what could say who somebody is, before a text leaves this app: addresses, numbers and the given names. */
export function withoutPersonalDetails(text: string, names: readonly string[] = []): string {
  const words = [...new Set(names.flatMap((n) => [n.trim(), ...n.trim().split(/\s+/)]))].filter((w) => w.length > 2).sort((a, b) => b.length - a.length);
  let out = text.replace(EMAIL, " ").replace(LINK, " ").replace(PHONE, " ");
  for (const word of words) out = out.replace(new RegExp(`(?<![\\p{L}\\p{M}])${escape(word)}(?![\\p{L}\\p{M}])`, "giu"), " ");
  return out.replace(/[^\S\n]+/g, " ").trim();
}

/** Lines joined up to a length; a line that no longer fits is left out whole, so no word is cut. */
export function linesUpTo(lines: readonly string[], max: number): string {
  let out = "";
  for (const line of lines) {
    const next = out ? `${out}\n${line}` : line;
    if (next.length > max) continue;
    out = next;
  }
  return out;
}

interface Tagged {
  theme: { slug: string } | null;
  eventType: { slug: string } | null;
  categories: { slug: string }[];
}
/** Real pictures that suit a look, by their tags (AI-03): the same theme first, then the same kind of work. */
export function suitablePictures<Item extends Tagged>(items: readonly Item[], look: { theme: string; eventType: string; categories: readonly string[] }, max = 6): Item[] {
  const score = (i: Item) =>
    (look.theme && i.theme?.slug === look.theme ? 4 : 0) + (i.categories.some((c) => look.categories.includes(c.slug)) ? 2 : 0) + (look.eventType && i.eventType?.slug === look.eventType ? 1 : 0);
  return items
    .map((item, order) => ({ item, order, points: score(item) }))
    .filter((x) => x.points > 0)
    .sort((a, b) => b.points - a.points || a.order - b.order)
    .slice(0, max)
    .map((x) => x.item);
}
