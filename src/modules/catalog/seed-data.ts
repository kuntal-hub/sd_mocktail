import type { ServiceKey } from "@/core/service-types";
import type { AddOnKind } from "./constants";

/**
 * Real starting data (D-024, D-093), not demo data: the client's 12 categories, the event types and
 * the add-on services of SRV-03. The owner can change all of it. No prices: they are the owner's.
 */
export const SEED_CATEGORIES: { slug: ServiceKey; en: string; bn: string; summary: { en: string; bn: string } }[] = [
  {
    slug: "catering",
    en: "Catering",
    bn: "ক্যাটারিং",
    summary: { en: "Food for your guests, with or without serving staff.", bn: "অতিথিদের খাবার, পরিবেশনের লোক সহ বা ছাড়া।" },
  },
  {
    slug: "decoration",
    en: "Decoration",
    bn: "সাজসজ্জা",
    summary: { en: "Stage, entrance, mandap and hall.", bn: "মঞ্চ, প্রবেশপথ, ছাদনাতলা ও হলের সাজ।" },
  },
  {
    slug: "lighting",
    en: "Lighting",
    bn: "আলোকসজ্জা",
    summary: { en: "Lights for the venue, the stage and the entrance.", bn: "অনুষ্ঠানবাড়ি, মঞ্চ ও প্রবেশপথের আলো।" },
  },
  {
    slug: "photography-videography",
    en: "Photography & Videography",
    bn: "ফটোগ্রাফি ও ভিডিওগ্রাফি",
    summary: { en: "Photos and video of your event.", bn: "আপনার অনুষ্ঠানের ছবি ও ভিডিও।" },
  },
  {
    slug: "makeup-styling",
    en: "Makeup & Styling",
    bn: "মেকআপ ও স্টাইলিং",
    summary: { en: "Makeup and styling for the day of the event.", bn: "অনুষ্ঠানের দিনের মেকআপ ও সাজ।" },
  },
  {
    slug: "mocktail-beverage",
    en: "Mocktail & Beverage",
    bn: "মকটেল ও পানীয়",
    summary: { en: "Mocktails and other drinks without alcohol.", bn: "মকটেল ও অন্যান্য অ্যালকোহলমুক্ত পানীয়।" },
  },
  {
    slug: "dj-sound",
    en: "DJ & Sound System",
    bn: "ডিজে ও সাউন্ড সিস্টেম",
    summary: { en: "Music and sound for the event.", bn: "অনুষ্ঠানের গান ও সাউন্ড।" },
  },
  {
    slug: "tent-furniture",
    en: "Tent & Furniture",
    bn: "প্যান্ডেল ও আসবাব",
    summary: { en: "Tents, tables, chairs and other furniture.", bn: "প্যান্ডেল, টেবিল, চেয়ার ও অন্যান্য আসবাব।" },
  },
  {
    slug: "flower-decoration",
    en: "Flower Decoration",
    bn: "ফুলের সাজ",
    summary: { en: "Flowers for the stage, the entrance and the tables.", bn: "মঞ্চ, প্রবেশপথ ও টেবিলের ফুল।" },
  },
  {
    slug: "hospitality-staff",
    en: "Hospitality & Staff",
    bn: "আপ্যায়ন ও কর্মী",
    summary: { en: "People to welcome and look after your guests.", bn: "অতিথিদের স্বাগত জানানো ও দেখাশোনার লোক।" },
  },
  {
    slug: "transport",
    en: "Transport",
    bn: "যাতায়াত",
    summary: { en: "Transport for your event.", bn: "আপনার অনুষ্ঠানের যাতায়াতের ব্যবস্থা।" },
  },
  {
    slug: "custom",
    en: "Custom Services",
    bn: "বিশেষ পরিষেবা",
    summary: { en: "Something not listed here? Tell us what you need.", bn: "তালিকায় নেই এমন কিছু চাই? আমাদের জানান।" },
  },
];

export const SEED_EVENT_TYPES = [
  { slug: "wedding", en: "Wedding", bn: "বিয়ে" },
  { slug: "reception", en: "Reception", bn: "বউভাত" },
  { slug: "birthday", en: "Birthday", bn: "জন্মদিন" },
  { slug: "engagement", en: "Engagement", bn: "আশীর্বাদ" },
  { slug: "annaprashan", en: "Annaprashan", bn: "অন্নপ্রাশন" },
  { slug: "corporate", en: "Corporate Events", bn: "কর্পোরেট অনুষ্ঠান" },
] as const;

export const SEED_ADD_ONS: { kind: AddOnKind; category: ServiceKey; slug: string; en: string; bn: string }[] = [
  { kind: "stage_decoration", category: "decoration", slug: "stage-decoration", en: "Stage decoration", bn: "মঞ্চসজ্জা" },
  { kind: "entrance_decoration", category: "decoration", slug: "entrance-decoration", en: "Entrance decoration", bn: "প্রবেশপথের সাজ" },
  { kind: "mandap", category: "decoration", slug: "mandap", en: "Mandap", bn: "ছাদনাতলা" },
  { kind: "return_gifts", category: "custom", slug: "return-gifts", en: "Return gifts", bn: "রিটার্ন গিফট" },
  { kind: "invitation_cards", category: "custom", slug: "invitation-cards", en: "Invitation cards", bn: "নিমন্ত্রণপত্র" },
  { kind: "extra_counters", category: "catering", slug: "extra-counters", en: "Extra food counters", bn: "অতিরিক্ত খাবারের কাউন্টার" },
  { kind: "special_arrangements", category: "custom", slug: "special-arrangements", en: "Special arrangements", bn: "বিশেষ ব্যবস্থা" },
];
