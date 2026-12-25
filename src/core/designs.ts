/**
 * Menu cards and invitations (§14.3, §14.4). A saved design is only words, a template name and a set
 * of colours; the templates themselves are code, so an old design always opens.
 */
import type { LocalDate, LocalTime } from "./dates";

export const DESIGN_KINDS = ["menu_card", "invitation"] as const;
export type DesignKind = (typeof DESIGN_KINDS)[number];

export const DESIGN_EVENT_TYPES = ["wedding", "reception", "birthday", "engagement", "annaprashan", "corporate"] as const;
export type DesignEventType = (typeof DESIGN_EVENT_TYPES)[number];

/** Which language the card is written in; `both` shows Bengali and English together. */
export const CARD_LANGUAGES = ["bn", "en", "both"] as const;
export type CardLanguage = (typeof CARD_LANGUAGES)[number];

/** Words in the languages of the card; "" where there is nothing. */
export interface Words {
  en: string;
  bn: string;
}
export const NO_WORDS: Words = { en: "", bn: "" };

/** The four colours of a card. `ink` and `accent` are readable on `paper`, `onAccent` on `accent`. */
export interface CardColors {
  paper: string;
  /** a second, quieter ground */
  tint: string;
  ink: string;
  accent: string;
  onAccent: string;
}

export const MENU_TEMPLATES = ["layers", "thala", "khata", "alpona", "garland", "jamdani"] as const;
export type MenuTemplate = (typeof MENU_TEMPLATES)[number];

export const INVITATION_TEMPLATES = [
  "mandap",
  "prajapati",
  "sandhya",
  "malabadal",
  "rings",
  "ghuri",
  "balloons",
  "payesh",
  "agenda",
] as const;
export type InvitationTemplate = (typeof INVITATION_TEMPLATES)[number];

/** The event types a template is drawn for. The first is the one it starts with. */
export const INVITATION_FOR: Record<InvitationTemplate, readonly DesignEventType[]> = {
  mandap: ["wedding"],
  prajapati: ["wedding"],
  sandhya: ["reception"],
  malabadal: ["reception", "wedding", "engagement"],
  rings: ["engagement"],
  ghuri: ["birthday"],
  balloons: ["birthday"],
  payesh: ["annaprashan"],
  agenda: ["corporate"],
};

const colors = (paper: string, tint: string, ink: string, accent: string, onAccent: string): CardColors => ({
  paper,
  tint,
  ink,
  accent,
  onAccent,
});

/** Three sets of colours for every template; the first is the one it starts with. */
export const CARD_COLORS: Record<MenuTemplate | InvitationTemplate, readonly [CardColors, CardColors, CardColors]> = {
  layers: [
    colors("#FAF8F2", "#F6D9A8", "#123D32", "#B4442B", "#FFFFFF"),
    colors("#F7F4FA", "#DCCBEA", "#2E1F47", "#7A3B8F", "#FFFFFF"),
    colors("#F1F8F6", "#BFE3D6", "#0F3A3A", "#14705F", "#FFFFFF"),
  ],
  thala: [
    colors("#123D32", "#174B3B", "#FAF8F2", "#D6B36A", "#123D32"),
    colors("#4A1420", "#5B1C2A", "#FBF3E6", "#E2BC74", "#4A1420"),
    colors("#16294A", "#1E355D", "#F4F6FA", "#DDBB78", "#16294A"),
  ],
  khata: [
    colors("#FFFDF7", "#F3E9D8", "#2A2320", "#A61E2B", "#FFFFFF"),
    colors("#FFFDF7", "#E9EFE6", "#22302A", "#1D5C46", "#FFFFFF"),
    colors("#FFFEFA", "#E8ECF4", "#20283A", "#27427E", "#FFFFFF"),
  ],
  alpona: [
    colors("#7B1E26", "#8C2A32", "#FFF8EC", "#F3D9B1", "#7B1E26"),
    colors("#FAF8F2", "#F1EDE2", "#123D32", "#7A5C1E", "#FFFFFF"),
    colors("#123D32", "#174B3B", "#FAF8F2", "#E5CB94", "#123D32"),
  ],
  garland: [
    colors("#FFFDF5", "#FCE7B8", "#4A2A12", "#B8500F", "#FFFFFF"),
    colors("#FFFBFB", "#F9DCDD", "#4A1626", "#A8294B", "#FFFFFF"),
    colors("#FBFDF9", "#DDECD3", "#1D3A24", "#3C6B2E", "#FFFFFF"),
  ],
  jamdani: [
    colors("#F6F1E4", "#E8DDC3", "#1D3557", "#1D3557", "#FFFFFF"),
    colors("#F8EFE9", "#EED9CC", "#5A1E1E", "#9A2F2A", "#FFFFFF"),
    colors("#F0F4EC", "#D9E4D0", "#17402F", "#17402F", "#FFFFFF"),
  ],
  mandap: [
    colors("#8E1B2A", "#A2293A", "#FFF6E9", "#F0C97E", "#8E1B2A"),
    colors("#FFF9EE", "#F9E3C5", "#6B1420", "#A81F33", "#FFFFFF"),
    colors("#123D32", "#1A5243", "#FAF8F2", "#E3C382", "#123D32"),
  ],
  prajapati: [
    colors("#F6C244", "#FBD978", "#5A1016", "#9C1C24", "#FFFFFF"),
    colors("#FBE9E4", "#F6D3CA", "#5E1530", "#A32650", "#FFFFFF"),
    colors("#EAF1E4", "#D3E2C6", "#1F3D22", "#8A2430", "#FFFFFF"),
  ],
  sandhya: [
    colors("#14213D", "#20305A", "#F8F3E6", "#F2C572", "#14213D"),
    colors("#2B1836", "#3D254B", "#FBF2F4", "#F0B9A0", "#2B1836"),
    colors("#0F332C", "#17463C", "#F5F6EE", "#E6C77F", "#0F332C"),
  ],
  malabadal: [
    colors("#FFFFFF", "#F4E9E4", "#3A2430", "#B03A5B", "#FFFFFF"),
    colors("#FFFDF8", "#F7E6C9", "#3D2A14", "#9A5A10", "#FFFFFF"),
    colors("#FBFDFB", "#DFEBE3", "#173A2C", "#2C6B4F", "#FFFFFF"),
  ],
  rings: [
    colors("#F3EEF6", "#DFD3E8", "#33214A", "#6C3F8C", "#FFFFFF"),
    colors("#EEF3F6", "#CFDFE8", "#173247", "#1E6385", "#FFFFFF"),
    colors("#FBF1EC", "#F3D8CA", "#4B2217", "#A5472B", "#FFFFFF"),
  ],
  ghuri: [
    colors("#CFE6F2", "#E6F3F9", "#12344A", "#B3261E", "#FFFFFF"),
    colors("#FFE3B8", "#FFF1DA", "#4A2508", "#0B5C63", "#FFFFFF"),
    colors("#DDEBD0", "#EEF5E6", "#1E3A1C", "#8A2A6B", "#FFFFFF"),
  ],
  balloons: [
    colors("#FFF6F0", "#FFD9C7", "#3B1C2C", "#B8324F", "#FFFFFF"),
    colors("#F1F6FF", "#CFE0FF", "#1A2A52", "#2F55B8", "#FFFFFF"),
    colors("#F3FBF4", "#CDEBD2", "#153A22", "#1F7040", "#FFFFFF"),
  ],
  payesh: [
    colors("#FFF4D6", "#FBE3A6", "#4A2C0F", "#A6431B", "#FFFFFF"),
    colors("#FCEBEA", "#F6CFCD", "#4B1C24", "#A5324A", "#FFFFFF"),
    colors("#E8F2F1", "#C7E0DD", "#143835", "#1B6660", "#FFFFFF"),
  ],
  agenda: [
    colors("#F4F5F3", "#E2E6E1", "#16241F", "#123D32", "#FFFFFF"),
    colors("#F3F4F7", "#DFE3EC", "#171D2B", "#1F3F8F", "#FFFFFF"),
    colors("#F7F4F1", "#EADFD6", "#2A1C14", "#9A3D14", "#FFFFFF"),
  ],
};
export const COLOR_COUNT = 3;

export interface MenuSection {
  title: Words;
  dishes: Words[];
}

export interface MenuCardContent {
  /** "Menu", "বিবাহ ভোজ" */
  title: Words;
  /** whose celebration it is */
  names: Words;
  date: LocalDate | "";
  message: Words;
  sections: MenuSection[];
}

export interface InvitationContent {
  eventType: DesignEventType;
  /** "Shubho Bibaho", "Rice ceremony" */
  title: Words;
  /** one line for one person or a company, two for a couple */
  names: Words;
  secondNames: Words;
  /** the words that invite */
  message: Words;
  date: LocalDate | "";
  time: LocalTime | "";
  venue: Words;
  address: Words;
  /** who invites */
  hosts: Words;
}

export const DESIGN_LIMITS = {
  perCustomer: 50,
  sections: 10,
  dishes: 25,
  short: 80,
  line: 120,
  message: 400,
} as const;

/** One field in the language of the card, falling back to the other so nothing silently disappears. */
export function wordsFor(words: Words, language: "en" | "bn"): string {
  return words[language] || words[language === "en" ? "bn" : "en"];
}

export const languagesOf = (language: CardLanguage): ("bn" | "en")[] => (language === "both" ? ["bn", "en"] : [language]);

/** Two people on an invitation, and a line that joins them. */
export const isCouple = (type: DesignEventType): boolean =>
  type === "wedding" || type === "reception" || type === "engagement";

const isEmpty = (words: Words) => !words.en.trim() && !words.bn.trim();

/** The menu as it is printed: lines nobody filled in are left out, and so are courses without a dish. */
export function printedMenu(content: MenuCardContent): MenuCardContent {
  return {
    ...content,
    sections: content.sections
      .map((s) => ({ ...s, dishes: s.dishes.filter((d) => !isEmpty(d)) }))
      .filter((s) => s.dishes.length > 0),
  };
}

/** Example words for what is still empty, so a design can be judged before it is filled in. */
export type SampleField = "names" | "firstName" | "secondName" | "childName" | "companyName" | "venue" | "address" | "hosts" | "dish";
export type Samples = Record<SampleField, Words>;
/** The label of a field that is still empty (messages: designs.fields). */
export type MissingField = "names" | "firstName" | "secondName" | "childName" | "companyName" | "date" | "venue" | "hosts" | "dishes";

/** Only for the preview: never saved, printed or shared. Names what it had to invent. */
export function menuWithSamples(content: MenuCardContent, samples: Samples): { content: MenuCardContent; missing: MissingField[] } {
  const missing: MissingField[] = [];
  const names = isEmpty(content.names) ? (missing.push("names"), samples.names) : content.names;
  if (printedMenu(content).sections.length > 0) return { content: { ...printedMenu(content), names }, missing };
  missing.push("dishes");
  const sections = content.sections.length > 0 ? content.sections : [{ title: NO_WORDS, dishes: [] }];
  return { content: { ...content, names, sections: sections.map((s) => ({ ...s, dishes: [samples.dish, samples.dish, samples.dish] })) }, missing };
}

/** The name fields of an invitation: a couple has two, everyone else one. */
export function nameFields(type: DesignEventType): ["firstName", "secondName"] | ["childName" | "companyName"] {
  if (isCouple(type)) return ["firstName", "secondName"];
  return [type === "corporate" ? "companyName" : "childName"];
}

export function invitationWithSamples(
  content: InvitationContent,
  samples: Samples,
  today: LocalDate,
): { content: InvitationContent; missing: MissingField[] } {
  const missing: MissingField[] = [];
  const fill = (words: Words, field: Exclude<MissingField, "date" | "dishes">) => {
    if (!isEmpty(words)) return words;
    missing.push(field);
    return samples[field];
  };
  const [first, second] = nameFields(content.eventType);
  return {
    content: {
      ...content,
      names: fill(content.names, first),
      secondNames: second ? fill(content.secondNames, second) : NO_WORDS,
      date: content.date || (missing.push("date"), today),
      venue: fill(content.venue, "venue"),
      address: isEmpty(content.venue) && isEmpty(content.address) ? samples.address : content.address,
      hosts: fill(content.hosts, "hosts"),
    },
    missing,
  };
}

/**
 * A saved menu as Phase 5 will hand it over: the dishes of each course, with public names only.
 * This is the one place that turns it into the words of a card; no price ever comes along.
 */
export interface MenuForCard {
  courses: { name: { en: string; bn?: string | null }; dishes: { name: { en: string; bn?: string | null } }[] }[];
}

export function sectionsFromMenu(menu: MenuForCard): MenuSection[] {
  const words = (name: { en: string; bn?: string | null }): Words => ({ en: name.en, bn: name.bn ?? "" });
  return menu.courses
    .filter((course) => course.dishes.length > 0)
    .slice(0, DESIGN_LIMITS.sections)
    .map((course) => ({
      title: words(course.name),
      dishes: course.dishes.slice(0, DESIGN_LIMITS.dishes).map((dish) => words(dish.name)),
    }));
}
