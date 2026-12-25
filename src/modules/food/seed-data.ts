import type { DishCategoryKey, Diet } from "./constants";

/**
 * Real starting data (FOOD-02, MENU-04), without a single price: the 17 food categories and the
 * dishes of the sample menu. The owner can change all of it.
 */
export const SEED_DISH_CATEGORIES: { slug: DishCategoryKey; en: string; bn: string }[] = [
  { slug: "rice", en: "Rice", bn: "ভাত ও পোলাও" },
  { slug: "roti-naan", en: "Roti & Naan", bn: "রুটি ও নান" },
  { slug: "dal", en: "Dal", bn: "ডাল" },
  { slug: "vegetable", en: "Vegetable", bn: "সবজি" },
  { slug: "fish", en: "Fish", bn: "মাছ" },
  { slug: "chicken", en: "Chicken", bn: "চিকেন" },
  { slug: "mutton", en: "Mutton", bn: "মটন" },
  { slug: "paneer", en: "Paneer", bn: "পনির" },
  { slug: "starter", en: "Starter", bn: "স্টার্টার" },
  { slug: "salad", en: "Salad", bn: "স্যালাড" },
  { slug: "chutney", en: "Chutney", bn: "চাটনি" },
  { slug: "papad", en: "Papad", bn: "পাঁপড়" },
  { slug: "sweet", en: "Sweet", bn: "মিষ্টি" },
  { slug: "ice-cream", en: "Ice Cream", bn: "আইসক্রিম" },
  { slug: "beverage", en: "Beverage", bn: "পানীয়" },
  { slug: "live-counter", en: "Live Counter", bn: "লাইভ কাউন্টার" },
  { slug: "custom", en: "Custom Food Items", bn: "অন্যান্য পদ" },
];

export interface SeedDish {
  slug: string;
  en: string;
  bn: string;
  category: DishCategoryKey;
  diet?: Diet;
  liveCounter?: boolean;
  /** Latin and Bengali spellings people type (MB-01). */
  keywords?: string[];
}

export const SEED_DISHES: SeedDish[] = [
  { slug: "coffee", en: "Coffee", bn: "কফি", category: "beverage" },
  { slug: "fuchka", en: "Fuchka", bn: "ফুচকা", category: "live-counter", liveCounter: true, keywords: ["phuchka", "puchka", "pani puri", "golgappa"] },
  { slug: "chilli-baby-corn", en: "Chilli Baby Corn", bn: "চিলি বেবি কর্ন", category: "starter", keywords: ["chili baby corn"] },
  { slug: "chicken-tikka", en: "Chicken Tikka", bn: "চিকেন টিক্কা", category: "starter", diet: "nonveg", keywords: ["murgh tikka"] },
  { slug: "chicken-reshmi-kebab", en: "Chicken Reshmi Kebab", bn: "চিকেন রেশমি কাবাব", category: "starter", diet: "nonveg", keywords: ["reshmi kabab"] },
  { slug: "mineral-water", en: "Mineral Water", bn: "মিনারেল ওয়াটার", category: "beverage", keywords: ["jol", "water bottle"] },
  { slug: "salad", en: "Salad", bn: "স্যালাড", category: "salad" },
  { slug: "baby-naan", en: "Baby Naan", bn: "বেবি নান", category: "roti-naan", keywords: ["nan"] },
  { slug: "puri", en: "Puri", bn: "পুরি", category: "roti-naan", keywords: ["poori", "luchi"] },
  { slug: "radhaballabhi", en: "Radhaballabhi", bn: "রাধাবল্লভী", category: "roti-naan", keywords: ["radhaballavi"] },
  { slug: "chana-masala", en: "Chana Masala", bn: "চানা মশলা", category: "vegetable", keywords: ["chhola", "chole", "chana moshla"] },
  { slug: "basanti-pulao", en: "Basanti Pulao", bn: "বাসন্তী পোলাও", category: "rice", keywords: ["basonti polao", "mishti pulao", "holud pulao"] },
  { slug: "white-rice", en: "White Rice", bn: "সাদা ভাত", category: "rice", keywords: ["bhat", "sada bhat", "plain rice"] },
  { slug: "mixed-vegetable", en: "Mixed Vegetable", bn: "মিক্সড ভেজিটেবল", category: "vegetable", keywords: ["mix veg", "sobji"] },
  { slug: "doi-katla", en: "Doi Katla", bn: "দই কাতলা", category: "fish", diet: "nonveg", keywords: ["doi maach", "katla mach"] },
  { slug: "mutton-kosha", en: "Mutton Kosha", bn: "মটন কষা", category: "mutton", diet: "nonveg", keywords: ["kosha mangsho", "kosha mangso", "কষা মাংস"] },
  { slug: "chicken-kosha", en: "Chicken Kosha", bn: "চিকেন কষা", category: "chicken", diet: "nonveg", keywords: ["murgi kosha", "মুরগি কষা"] },
  { slug: "paneer", en: "Paneer", bn: "পনির", category: "paneer", keywords: ["ponir"] },
  { slug: "tomato-chutney", en: "Tomato Chutney", bn: "টমেটোর চাটনি", category: "chutney", keywords: ["tometo chatni"] },
  { slug: "khejur-chutney", en: "Khejur Chutney", bn: "খেজুরের চাটনি", category: "chutney", keywords: ["date chutney", "khejur chatni"] },
  { slug: "papad", en: "Papad", bn: "পাঁপড়", category: "papad", keywords: ["papor", "papadum"] },
  { slug: "sandesh", en: "Sandesh", bn: "সন্দেশ", category: "sweet", keywords: ["sondesh"] },
  { slug: "nolen-gurer-rosogolla", en: "Nolen Gurer Rosogolla", bn: "নলেন গুড়ের রসগোল্লা", category: "sweet", keywords: ["rasgulla", "roshogolla"] },
  { slug: "mishti-doi", en: "Mishti Doi", bn: "মিষ্টি দই", category: "sweet", keywords: ["misti doi", "sweet curd"] },
  { slug: "ice-cream", en: "Ice Cream", bn: "আইসক্রিম", category: "ice-cream" },
  { slug: "paan-masala", en: "Paan Masala", bn: "পান মশলা", category: "custom", keywords: ["pan masala", "mouth freshener"] },
];
