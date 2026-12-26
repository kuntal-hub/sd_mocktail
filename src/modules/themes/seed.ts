import type { ThemeSlug } from "./constants";
import type { ThemeDoc } from "./model";

type SeedTheme = Pick<ThemeDoc, "name" | "story"> & {
  slug: ThemeSlug;
  palette: { name: { en: string; bn: string }; hex: string }[];
  decorIdeas: { area: string; text: { en: string; bn: string } }[];
  matchingCategories: string[];
};
const colour = (hex: string, en: string, bn: string) => ({ hex, name: { en, bn } });
const idea = (area: string, en: string, bn: string) => ({ area, text: { en, bn } });

/** Starting texts for the six collections. They are ideas for a look, not claims about past work. */
export const THEMES: SeedTheme[] = [
  {
    slug: "bengali-traditional",
    name: { en: "Bengali Traditional", bn: "বাঙালি ঐতিহ্য" },
    story: {
      en: "Red and white, conch shells and marigold. This look begins with alpona at the door and a brass lamp beside it, and keeps every ritual in view: the topor, the mukut, the banana plants at the gate.",
      bn: "লাল-সাদা, শাঁখ আর গাঁদা। দরজায় আলপনা আর পাশে পিতলের প্রদীপ দিয়ে শুরু হয় এই সাজ। টোপর, মুকুট, দোরগোড়ার কলাগাছ: প্রতিটি আচারই থাকে চোখের সামনে।",
    },
    palette: [
      colour("#A3212B", "Alta red", "আলতা লাল"),
      colour("#FBF6EA", "Shola white", "শোলার সাদা"),
      colour("#E39A1F", "Marigold", "গাঁদা হলুদ"),
      colour("#B98B3E", "Brass", "পিতল"),
      colour("#2F5D3A", "Banana leaf", "কলাপাতা সবুজ"),
    ],
    decorIdeas: [
      idea("entrance", "Alpona on the floor, two banana plants, and a water pot with mango leaves on each side.", "মেঝেতে আলপনা, দুপাশে কলাগাছ আর আমপাতা দেওয়া মঙ্গলঘট।"),
      idea("stage", "A shola-work backdrop in white with a thin red border, and a low wooden seat for two.", "সরু লাল পাড় দেওয়া সাদা শোলার কাজের পটভূমি, আর দুজনের জন্য নিচু কাঠের পিঁড়ি।"),
      idea("tables", "Banana leaves on white cloth, with earthen cups for water.", "সাদা চাদরের উপর কলাপাতা, আর জলের জন্য মাটির ভাঁড়।"),
      idea("lighting", "Rows of brass lamps low to the ground and warm light from above.", "মাটির কাছাকাছি পিতলের প্রদীপের সারি, আর উপর থেকে উষ্ণ আলো।"),
      idea("flowers", "Marigold strings with tuberose, hung in straight lines.", "রজনীগন্ধার সঙ্গে গাঁদার মালা, সোজা সারিতে ঝোলানো।"),
    ],
    matchingCategories: ["decoration", "flower-decoration", "catering"],
  },
  {
    slug: "royal",
    name: { en: "Royal", bn: "রাজকীয়" },
    story: {
      en: "The feeling of an old Kolkata mansion on a festival evening: tall arches, deep green and wine, gold that catches lamplight. It suits a large hall and a slow, formal entrance.",
      bn: "উৎসবের সন্ধ্যায় পুরনো কলকাতার বনেদি বাড়ির আবহ: উঁচু খিলান, গাঢ় সবুজ আর মেরুন, প্রদীপের আলোয় ঝলমলে সোনালি। বড় হল আর ধীর, আনুষ্ঠানিক প্রবেশের সঙ্গে এই সাজ মানায়।",
    },
    palette: [
      colour("#5A1027", "Wine", "মেরুন"),
      colour("#123D32", "Deep green", "গাঢ় সবুজ"),
      colour("#C99A3B", "Old gold", "পুরনো সোনা"),
      colour("#F3E7CF", "Candle cream", "মোমের আভা"),
      colour("#2A1A16", "Dark wood", "গাঢ় কাঠ"),
    ],
    decorIdeas: [
      idea("entrance", "Three arches one behind another, each a little smaller, with a runner down the middle.", "একটির পিছনে একটি, ক্রমশ ছোট তিনটি খিলান, মাঝখানে লম্বা গালিচা।"),
      idea("stage", "Velvet drapes in wine, a carved sofa, and tall brass stands at both ends.", "মেরুন মখমলের পর্দা, খোদাই করা সোফা, আর দুপাশে উঁচু পিতলের স্ট্যান্ড।"),
      idea("seating", "High-backed chairs for the families near the stage, round tables behind.", "মঞ্চের কাছে পরিবারের জন্য উঁচু পিঠের চেয়ার, পিছনে গোল টেবিল।"),
      idea("lighting", "Chandeliers dimmed low, with candles on every table.", "ঝাড়বাতির আলো কমানো, আর প্রতিটি টেবিলে মোমবাতি।"),
      idea("flowers", "Dark red roses in brass bowls, kept low so people can see each other.", "পিতলের পাত্রে গাঢ় লাল গোলাপ, নিচু করে সাজানো, যাতে সবাই সবাইকে দেখতে পান।"),
    ],
    matchingCategories: ["decoration", "lighting", "tent-furniture"],
  },
  {
    slug: "floral",
    name: { en: "Floral", bn: "ফুলেল" },
    story: {
      en: "Flowers do all the work here. Choose two or three kinds that are in season and use many of them, so the hall smells as good as it looks.",
      bn: "এখানে সব কাজ ফুলের। মরশুমের দু-তিন রকম ফুল বেছে নিন আর সেগুলিই অনেক করে সাজান, যাতে হলের গন্ধও তার সাজের মতোই মন ভোলায়।",
    },
    palette: [
      colour("#D9798B", "Rose", "গোলাপি"),
      colour("#F7E3DD", "Petal", "পাপড়ি রং"),
      colour("#F2C14E", "Champa", "চাঁপা"),
      colour("#7C9A6B", "Leaf", "পাতা সবুজ"),
      colour("#FFFDF7", "Jasmine", "জুঁই সাদা"),
    ],
    decorIdeas: [
      idea("entrance", "One full arch of flowers, thick at the base and light at the top.", "গোড়ায় ঘন আর উপরে হালকা, এমন একটি সম্পূর্ণ ফুলের খিলান।"),
      idea("stage", "A wall of white flowers with a single band of colour across it.", "সাদা ফুলের দেওয়াল, তার উপর একটিমাত্র রঙের ফিতে।"),
      idea("tables", "Loose petals and one small vase; leave room for the plates.", "ছড়ানো পাপড়ি আর একটি ছোট ফুলদানি; থালার জায়গা যেন থাকে।"),
      idea("lighting", "Plain warm light, so the colours of the flowers stay true.", "সাধারণ উষ্ণ আলো, যাতে ফুলের রং ঠিক থাকে।"),
      idea("flowers", "Ask what is fresh that week. Jasmine and tuberose carry their scent far.", "সেই সপ্তাহে কোন ফুল টাটকা, জেনে নিন। জুঁই আর রজনীগন্ধার গন্ধ অনেক দূর ছড়ায়।"),
    ],
    matchingCategories: ["flower-decoration", "decoration", "photography-videography"],
  },
  {
    slug: "minimal",
    name: { en: "Minimal", bn: "ছিমছাম" },
    story: {
      en: "Few things, chosen well. Plain cloth, clear lines and a lot of empty space, so people notice faces, food and conversation first.",
      bn: "অল্প জিনিস, কিন্তু বেছে নেওয়া। সাদামাটা কাপড়, পরিষ্কার রেখা আর অনেকটা ফাঁকা জায়গা, যাতে আগে চোখে পড়ে মানুষের মুখ, খাবার আর গল্প।",
    },
    palette: [
      colour("#F6F3EC", "Rice white", "চালের সাদা"),
      colour("#D8CFBF", "Linen", "লিনেন"),
      colour("#8A9A8B", "Sage", "ধূসর সবুজ"),
      colour("#4B5150", "Slate", "স্লেট"),
      colour("#C6A15B", "Thin gold", "হালকা সোনালি"),
    ],
    decorIdeas: [
      idea("entrance", "One clear name board and one tall plant.", "একটি স্পষ্ট নামফলক আর একটি লম্বা গাছ।"),
      idea("stage", "A single plain drape with one branch of flowers across it.", "একটি সাদামাটা পর্দা, তার উপর আড়াআড়ি একটি ফুলের ডাল।"),
      idea("seating", "The same simple chair everywhere, without covers.", "সব জায়গায় একই রকম সাধারণ চেয়ার, কভার ছাড়া।"),
      idea("tables", "Bare wood or one plain cloth, with a single stem in a glass.", "খালি কাঠ বা একরঙা চাদর, আর কাচের গ্লাসে একটিমাত্র ফুল।"),
      idea("lighting", "Even, soft light. No colours and nothing that moves.", "সমান, নরম আলো। কোনও রং নয়, নড়াচড়াও নয়।"),
    ],
    matchingCategories: ["decoration", "tent-furniture", "lighting"],
  },
  {
    slug: "modern",
    name: { en: "Modern", bn: "আধুনিক" },
    story: {
      en: "Shapes, light and music. Good for a reception with dancing or a company evening: a clean stage, strong lighting and a mocktail counter as the meeting point.",
      bn: "আকার, আলো আর সুর। নাচগানের রিসেপশন বা অফিসের সন্ধ্যার জন্য মানানসই: পরিচ্ছন্ন মঞ্চ, জোরালো আলো, আর সবার জমায়েতের জায়গা হিসেবে মকটেল কাউন্টার।",
    },
    palette: [
      colour("#15202B", "Night blue", "রাতের নীল"),
      colour("#2E6F73", "Teal", "ময়ূরকণ্ঠী"),
      colour("#E8E6E1", "Pale grey", "হালকা ধূসর"),
      colour("#E07A4B", "Orange peel", "কমলার খোসা"),
      colour("#D6B36A", "Gold line", "সোনালি রেখা"),
    ],
    decorIdeas: [
      idea("entrance", "A lit frame people walk through, with the event name on one side.", "আলোকিত একটি ফ্রেমের মধ্যে দিয়ে প্রবেশ, একপাশে অনুষ্ঠানের নাম।"),
      idea("stage", "Panels at different heights with light behind them.", "নানা উচ্চতার প্যানেল, পিছন থেকে আলো।"),
      idea("seating", "Lounge corners with low sofas, and standing tables near the counter.", "নিচু সোফা দিয়ে আড্ডার কোণ, আর কাউন্টারের কাছে দাঁড়িয়ে খাওয়ার টেবিল।"),
      idea("lighting", "Two colours only, slow changes during dinner and brighter for dancing.", "শুধু দুটি রং; খাওয়ার সময়ে ধীরে বদলায়, নাচের সময়ে উজ্জ্বল।"),
      idea("tables", "Dark cloth, clear glass and a citrus garnish as the only colour.", "গাঢ় চাদর, স্বচ্ছ কাচ, আর একমাত্র রং লেবুর সাজ।"),
    ],
    matchingCategories: ["lighting", "dj-sound", "mocktail-beverage"],
  },
  {
    slug: "rustic",
    name: { en: "Rustic", bn: "গ্রামীণ" },
    story: {
      en: "A courtyard afternoon: jute, bamboo, clay and lanterns. It works outdoors and in winter, and suits an annaprashan or a small wedding as much as a birthday.",
      bn: "উঠোনের এক বিকেল: পাট, বাঁশ, মাটি আর লণ্ঠন। খোলা জায়গায় আর শীতকালে এই সাজ খুব মানায়, অন্নপ্রাশন, ছোট বিয়ে কিংবা জন্মদিন, সবেতেই।",
    },
    palette: [
      colour("#8C5A35", "Clay", "পোড়ামাটি"),
      colour("#CDB38B", "Jute", "পাট"),
      colour("#5E6B3C", "Field green", "মাঠের সবুজ"),
      colour("#F4ECDC", "Raw cotton", "কাঁচা সুতি"),
      colour("#B5452C", "Terracotta red", "টেরাকোটা লাল"),
    ],
    decorIdeas: [
      idea("entrance", "A bamboo gate with jute rope and a clay pot of leaves.", "পাটের দড়ি বাঁধা বাঁশের তোরণ, পাশে পাতাভরা মাটির কলসি।"),
      idea("stage", "Woven mats as the backdrop, with a terracotta panel in the middle.", "পটভূমিতে মাদুর, মাঝখানে টেরাকোটার ফলক।"),
      idea("seating", "Low wooden benches and floor mats with cushions.", "নিচু কাঠের বেঞ্চ, আর মেঝেতে গদি পাতা মাদুর।"),
      idea("tables", "Sal-leaf plates and clay cups on bare wood.", "খালি কাঠের উপর শালপাতার থালা আর মাটির ভাঁড়।"),
      idea("lighting", "Lanterns at different heights, lit before sunset.", "নানা উচ্চতায় লণ্ঠন, সূর্যাস্তের আগেই জ্বালানো।"),
    ],
    matchingCategories: ["decoration", "catering", "tent-furniture"],
  },
];
