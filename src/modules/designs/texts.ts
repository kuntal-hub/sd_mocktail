import "server-only";
import { getTranslations } from "next-intl/server";
import {
  type CardLanguage,
  DESIGN_EVENT_TYPES,
  type DesignEventType,
  INVITATION_TEMPLATES,
  type InvitationContent,
  isCouple,
  MENU_TEMPLATES,
  type MenuCardContent,
  NO_WORDS,
  printedMenu,
  type SampleField,
  type Samples,
  type Words,
  wordsFor,
} from "@/core/designs";
import { qrPicture } from "@/lib/qr";
import type { CardDictionary } from "./components/card-parts";
import type { CardLook } from "./components/design-card";
import type { Design } from "./queries";

/**
 * Words that stand on the cards. A card has its own language, which need not be the reader's, so these
 * are always read in both.
 */
const both = async () =>
  ({
    en: await getTranslations({ locale: "en", namespace: "designs" }),
    bn: await getTranslations({ locale: "bn", namespace: "designs" }),
  }) as const;

export async function cardDictionary(): Promise<CardDictionary> {
  const t = await both();
  const words = (lang: "en" | "bn") => ({
    menu: t[lang]("card.menu"),
    and: t[lang]("card.and"),
    hosts: t[lang]("card.hosts"),
    reply: t[lang]("card.reply"),
  });
  return { en: words("en"), bn: words("bn") };
}

const SAMPLE_FIELDS: SampleField[] = ["names", "firstName", "secondName", "childName", "companyName", "venue", "address", "hosts", "dish"];

/** What the editors need besides the design itself: the words of the card, examples and first texts. */
export interface DesignTexts {
  dictionary: CardDictionary;
  samples: Samples;
  starters: Record<DesignEventType, { title: Words; message: Words }>;
  courses: Words[];
}

export async function designTexts(): Promise<DesignTexts> {
  const t = await both();
  const words = (key: Parameters<(typeof t)["en"]>[0]): Words => ({ en: t.en(key), bn: t.bn(key) });
  return {
    dictionary: await cardDictionary(),
    samples: Object.fromEntries(SAMPLE_FIELDS.map((f) => [f, words(`sample.${f}`)])) as Samples,
    starters: Object.fromEntries(
      DESIGN_EVENT_TYPES.map((type) => [type, { title: words(`starter.${type}.title`), message: words(`starter.${type}.message`) }]),
    ) as DesignTexts["starters"],
    courses: [words("starter.courses.one"), words("starter.courses.two"), words("starter.courses.three")],
  };
}

export function newMenu(texts: DesignTexts): MenuCardContent {
  return {
    title: { en: texts.dictionary.en.menu, bn: texts.dictionary.bn.menu },
    names: NO_WORDS,
    date: "",
    message: NO_WORDS,
    sections: texts.courses.map((title) => ({ title, dishes: [] })),
  };
}

export function newInvitation(texts: DesignTexts, eventType: DesignEventType): InvitationContent {
  return {
    eventType,
    ...texts.starters[eventType],
    names: NO_WORDS,
    secondNames: NO_WORDS,
    date: "",
    time: "",
    venue: NO_WORDS,
    address: NO_WORDS,
    hosts: NO_WORDS,
  };
}

/** How a saved design is drawn, with nothing on it but its own words. `token` is the private link it is seen through, if any. */
export function lookOf(design: Design, dictionary: CardDictionary, token?: string): CardLook {
  const { language, colorSet } = design;
  if (design.kind === "menu_card") {
    return { kind: design.kind, template: design.template, content: printedMenu(design.content), language, colorSet, dictionary };
  }
  const query = token ? `?t=${encodeURIComponent(token)}` : "";
  const photoUrl = design.photoId ? `/api/photos/${design.photoId}${query}` : null;
  const reply = design.replyUrl ? { url: design.replyUrl, qr: qrPicture(design.replyUrl) } : null;
  return { kind: design.kind, template: design.template, content: design.content, language, colorSet, dictionary, photoUrl, reply };
}

/** What a design is called in a list: whose it is, else its heading. "" when both are empty. */
export function designName(design: Design, locale: "en" | "bn", and: string): string {
  const { content } = design;
  const names =
    "secondNames" in content && isCouple(content.eventType) ? [content.names, content.secondNames] : [content.names];
  return names.map((n) => wordsFor(n, locale)).filter(Boolean).join(` ${and} `) || wordsFor(content.title, locale);
}

/** The language of a page that holds nothing but the card (D-044). */
export const pageLanguage = (language: CardLanguage): "en" | "bn" => (language === "en" ? "en" : "bn");

export const isTemplate = {
  menu: (key: unknown) => MENU_TEMPLATES.find((t) => t === key),
  invitation: (key: unknown) => INVITATION_TEMPLATES.find((t) => t === key),
};
