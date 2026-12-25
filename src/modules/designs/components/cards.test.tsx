import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  CARD_LANGUAGES,
  type CardLanguage,
  CARD_COLORS,
  INVITATION_FOR,
  INVITATION_TEMPLATES,
  type InvitationContent,
  MENU_TEMPLATES,
  type MenuCardContent,
} from "@/core/designs";
import { qrPicture } from "@/lib/qr";
import type { CardDictionary } from "./card-parts";
import { InvitationCard } from "./invitation-cards";
import { MenuCard } from "./menu-cards";

const dictionary: CardDictionary = {
  en: { menu: "Menu", and: "and", hosts: "Invited by", reply: "Please reply" },
  bn: { menu: "আহার-সূচি", and: "ও", hosts: "নিমন্ত্রণে", reply: "উত্তর দিন" },
};
const w = (en: string, bn: string) => ({ en, bn });
const menu: MenuCardContent = {
  title: w("Wedding feast", "বিবাহ ভোজ"),
  names: w("Lakshmi and Shree", "লক্ষ্মী ও শ্রী"),
  date: "2027-01-20",
  message: w("Eat well", "তৃপ্তি করে খান"),
  sections: [{ title: w("Main course", "প্রধান পদ"), dishes: [w("Basanti pulao", "বাসন্তী পোলাও"), w("Chutney", "চাটনি")] }],
};
const invitation: InvitationContent = {
  eventType: "wedding",
  title: w("Our wedding", "শুভ বিবাহ"),
  names: w("Lakshmi", "লক্ষ্মী"),
  secondNames: w("Shreyas", "শ্রেয়স"),
  message: w("Please come", "সাদর নিমন্ত্রণ"),
  date: "2027-01-20",
  time: "18:30",
  venue: w("Utsav Hall", "উৎসব ভবন"),
  address: w("Garia, Kolkata", "গড়িয়া, কলকাতা"),
  hosts: w("The Sen family", "সেন পরিবার"),
};
const wordsOf = (content: object): Record<"en" | "bn", string[]> => {
  const found = { en: [] as string[], bn: [] as string[] };
  const walk = (value: unknown): void => {
    if (typeof value !== "object" || value === null) return;
    if ("en" in value && "bn" in value) {
      found.en.push(value.en as string);
      found.bn.push(value.bn as string);
    } else Object.values(value).forEach(walk);
  };
  walk(content);
  return found;
};
/** Every word appears whole: Bengali is never cut into pieces (§19.5). */
function expectWords(html: string, content: object, language: CardLanguage, name: string) {
  const words = wordsOf(content);
  for (const lang of ["en", "bn"] as const) {
    for (const word of words[lang]) {
      const shown = html.includes(word);
      if (language === "both" || language === lang) expect(shown, `${name}: ${word}`).toBe(true);
      else expect(shown, `${name}: ${word}`).toBe(false);
    }
  }
}

describe.each(CARD_LANGUAGES)("in %s", (language) => {
  it.each(MENU_TEMPLATES)("the menu card %s shows every word", (template) => {
    const html = renderToStaticMarkup(<MenuCard template={template} language={language} colors={CARD_COLORS[template][0]} dictionary={dictionary} content={menu} />);
    expectWords(html, menu, language, template);
    expect(html).not.toContain("class=");
  });

  it.each(INVITATION_TEMPLATES)("the invitation %s shows every word, a photo and the reply place", (template) => {
    const props = { template, language, colors: CARD_COLORS[template][0], dictionary, content: invitation };
    const plain = renderToStaticMarkup(<InvitationCard {...props} />);
    expectWords(plain, invitation, language, template);
    expect(plain).not.toContain("class=");
    expect(plain).not.toContain("data-reply");
    expect(plain).not.toContain("<img");

    const url = "https://example.com/bn/e/abc";
    const full = renderToStaticMarkup(<InvitationCard {...props} photoUrl="/api/photos/1" reply={{ url, qr: qrPicture(url) }} />);
    expect(full.match(/data-reply/g)).toHaveLength(1);
    expect(full).toContain("example.com/bn/e/abc");
    expect(full.match(/<img/g)).toHaveLength(1);
  });
});

it("one person's invitation has no second name", () => {
  for (const template of INVITATION_TEMPLATES) {
    const eventType = INVITATION_FOR[template][0]!;
    if (["wedding", "reception", "engagement"].includes(eventType)) continue;
    const html = renderToStaticMarkup(
      <InvitationCard template={template} language="en" colors={CARD_COLORS[template][0]} dictionary={dictionary} content={{ ...invitation, eventType }} />,
    );
    expect(html, template).not.toContain("Shreyas");
  }
});
