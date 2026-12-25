import type { SlotRule } from "./constants";

/**
 * The client's sample (MENU-04): 19 places, with the dishes of food/seed-data.ts. `served` are the
 * dishes on the plate until someone chooses others; for "alternatives" that can be several.
 */
export interface SeedSlot {
  rule: SlotRule;
  dishes: string[];
  served: string[];
}
const one = (dish: string): SeedSlot => ({ rule: "single", dishes: [dish], served: [dish] });
const choose = (...dishes: string[]): SeedSlot => ({ rule: "choose_one", dishes, served: [dishes[0]!] });

export const SEED_MENU = {
  slug: "bengali-wedding-catering",
  name: { en: "Bengali Wedding Catering", bn: "বাঙালি বিয়ের ক্যাটারিং" },
  guests: 800,
  sections: [
    {
      key: "starter",
      title: { en: "Starter & Stall", bn: "স্টার্টার ও স্টল" },
      slots: [one("coffee"), one("fuchka"), one("chilli-baby-corn"), one("chicken-tikka"), one("chicken-reshmi-kebab")],
    },
    {
      key: "main",
      title: { en: "Main Course", bn: "মূল পর্ব" },
      slots: [
        one("mineral-water"),
        one("salad"),
        choose("baby-naan", "puri", "radhaballabhi"),
        one("chana-masala"),
        one("basanti-pulao"),
        one("white-rice"),
        one("mixed-vegetable"),
        one("doi-katla"),
        // Paneer is the vegetarian alternative beside the meat dish, so both are served.
        { rule: "alternatives", dishes: ["mutton-kosha", "chicken-kosha", "paneer"], served: ["mutton-kosha", "paneer"] },
        choose("tomato-chutney", "khejur-chutney"),
        one("papad"),
        choose("sandesh", "nolen-gurer-rosogolla"),
        choose("mishti-doi", "ice-cream"),
        one("paan-masala"),
      ],
    },
  ],
} satisfies {
  slug: string;
  name: { en: string; bn: string };
  guests: number;
  sections: { key: string; title: { en: string; bn: string }; slots: SeedSlot[] }[];
};
