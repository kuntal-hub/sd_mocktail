import { describe, expect, it } from "vitest";
import {
  CARD_COLORS,
  DESIGN_EVENT_TYPES,
  DESIGN_LIMITS,
  INVITATION_FOR,
  INVITATION_TEMPLATES,
  type InvitationContent,
  invitationWithSamples,
  MENU_TEMPLATES,
  type MenuCardContent,
  menuWithSamples,
  NO_WORDS,
  printedMenu,
  type Samples,
  sectionsFromMenu,
  wordsFor,
} from "./designs";

const w = (en: string, bn = "") => ({ en, bn });
const samples = Object.fromEntries(
  ["names", "firstName", "secondName", "childName", "companyName", "venue", "address", "hosts", "dish"].map((k) => [k, w(`sample ${k}`)]),
) as Samples;
const menu: MenuCardContent = { title: w("Menu"), names: NO_WORDS, date: "", message: NO_WORDS, sections: [] };
const invitation: InvitationContent = {
  eventType: "wedding", title: w("Wedding"), names: NO_WORDS, secondNames: NO_WORDS, message: NO_WORDS,
  date: "", time: "", venue: NO_WORDS, address: NO_WORDS, hosts: NO_WORDS,
};

function contrast(a: string, b: string): number {
  const light = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [high, low] = [light(a), light(b)].sort((x, y) => y - x) as [number, number];
  return (high + 0.05) / (low + 0.05);
}

describe("templates", () => {
  it("are enough and cover every occasion (§14.3, §14.4)", () => {
    expect(MENU_TEMPLATES.length).toBeGreaterThanOrEqual(6);
    expect(INVITATION_TEMPLATES.length).toBeGreaterThanOrEqual(8);
    for (const type of DESIGN_EVENT_TYPES) {
      expect(INVITATION_TEMPLATES.some((key) => INVITATION_FOR[key].includes(type)), type).toBe(true);
    }
  });

  it("are readable in every set of colours", () => {
    for (const [key, sets] of Object.entries(CARD_COLORS)) {
      for (const [i, c] of sets.entries()) {
        const name = `${key} ${i}`;
        expect(contrast(c.ink, c.paper), `${name} ink on paper`).toBeGreaterThanOrEqual(7);
        expect(contrast(c.ink, c.tint), `${name} ink on tint`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(c.accent, c.paper), `${name} accent on paper`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(c.onAccent, c.accent), `${name} on accent`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

describe("the words of a card", () => {
  it("fall back to the other language, so nothing silently disappears", () => {
    expect(wordsFor(w("Rice", "ভাত"), "bn")).toBe("ভাত");
    expect(wordsFor(w("Rice"), "bn")).toBe("Rice");
  });

  it("leave out empty dishes and courses", () => {
    const sections = [
      { title: w("Main"), dishes: [w("Rice"), NO_WORDS, w("  ")] },
      { title: w("Sweets"), dishes: [] },
    ];
    expect(printedMenu({ ...menu, sections }).sections).toEqual([{ title: w("Main"), dishes: [w("Rice")] }]);
  });

  it("get examples only where something is missing, and say where", () => {
    const empty = menuWithSamples({ ...menu, sections: [{ title: w("Main"), dishes: [] }] }, samples);
    expect(empty.missing).toEqual(["names", "dishes"]);
    expect(empty.content.sections[0]!.dishes[0]).toEqual(samples.dish);
    const full = { ...menu, names: w("Riya"), sections: [{ title: w("Main"), dishes: [w("Rice")] }] };
    expect(menuWithSamples(full, samples)).toEqual({ content: full, missing: [] });

    expect(invitationWithSamples(invitation, samples, "2027-01-20").missing).toEqual(["firstName", "secondName", "date", "venue", "hosts"]);
    const one = invitationWithSamples({ ...invitation, eventType: "birthday", names: w("Mou") }, samples, "2027-01-20");
    expect(one.missing).toEqual(["date", "venue", "hosts"]);
    expect(one.content).toMatchObject({ names: w("Mou"), secondNames: NO_WORDS, date: "2027-01-20" });
    expect(invitationWithSamples({ ...invitation, venue: w("Our home") }, samples, "2027-01-20").content.address).toEqual(NO_WORDS);
  });

  it("come from a saved menu without anything but names", () => {
    const dish = { name: { en: "Rice", bn: "ভাত" }, pricePaise: 100_00 };
    const sections = sectionsFromMenu({
      courses: [
        { name: { en: "Main" }, dishes: Array.from({ length: 40 }, () => dish) },
        { name: { en: "Empty", bn: null }, dishes: [] },
      ],
    });
    expect(sections).toHaveLength(1);
    expect(sections[0]!.title).toEqual(w("Main"));
    expect(sections[0]!.dishes).toHaveLength(DESIGN_LIMITS.dishes);
    expect(sections[0]!.dishes[0]).toEqual({ en: "Rice", bn: "ভাত" });
  });
});
