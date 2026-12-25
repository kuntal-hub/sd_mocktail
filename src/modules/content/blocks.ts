/**
 * The website texts the owner can change (D-022, PUB-02, PUB-12, PUB-13): one document per key in
 * `siteContent`. Every block has the same simple shape (an optional heading and text, and an optional
 * list of items), so one form edits them all and each public page decides how to show its own.
 */
export const BLOCK_KEYS = ["hero", "why", "about", "team", "faq", "terms", "privacy", "cancellation"] as const;
export type BlockKey = (typeof BLOCK_KEYS)[number];

export const POLICY_KEYS = ["terms", "privacy", "cancellation"] as const satisfies readonly BlockKey[];
export type PolicyKey = (typeof POLICY_KEYS)[number];
export const isPolicy = (key: BlockKey): key is PolicyKey => (POLICY_KEYS as readonly string[]).includes(key);

export function isBlockKey(value: unknown): value is BlockKey {
  return typeof value === "string" && (BLOCK_KEYS as readonly string[]).includes(value);
}

interface ItemRule {
  /** "Question", "Name", … (owner panel, English) */
  one: string;
  title: string;
  text: string;
  /** an item may have a title only */
  textOptional?: boolean;
  photo?: boolean;
  max: number;
}

interface BlockRule {
  name: string;
  /** what it is and where it appears */
  about: string;
  heading?: string;
  text?: string;
  items?: ItemRule;
}

export const BLOCKS: Record<BlockKey, BlockRule> = {
  hero: {
    name: "Home page headline",
    about: "The first words visitors read. Leave it empty to use the standard headline.",
    heading: "Headline",
    text: "One line under it",
  },
  why: {
    name: "Why choose us",
    about: "Shown on the home page and the About page. Hidden while it is empty. Write only what is true and you can stand behind.",
    items: { one: "reason", title: "Reason", text: "Explanation", max: 8 },
  },
  about: {
    name: "About us",
    about: "Your story and what you stand for, on the About page.",
    text: "Your story",
    items: { one: "value", title: "Value", text: "What it means", max: 8 },
  },
  team: {
    name: "Our team",
    about: "Only people who agreed to be shown. The Team page is hidden while this is empty.",
    items: { one: "person", title: "Name", text: "Work they do", photo: true, max: 40 },
  },
  faq: {
    name: "Questions and answers",
    about: "Questions customers often ask. The page is hidden while this is empty.",
    items: { one: "question", title: "Question", text: "Answer", max: 60 },
  },
  terms: {
    name: "Terms and conditions",
    about: "Starts as a draft. Read it, change what is not right for you, then confirm it.",
    items: { one: "section", title: "Section title", text: "Text", max: 30 },
  },
  privacy: {
    name: "Privacy policy",
    about: "Starts as a draft that describes what this website really does. Read it, then confirm it.",
    items: { one: "section", title: "Section title", text: "Text", max: 30 },
  },
  cancellation: {
    name: "Cancellation and refund policy",
    about: "Starts as a draft without amounts, because only you decide them. Read it, complete it, then confirm it.",
    items: { one: "section", title: "Section title", text: "Text", max: 30 },
  },
};
