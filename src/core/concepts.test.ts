import { describe, expect, it } from "vitest";
import { linesUpTo, mentionsPrice, suitablePictures, withoutPersonalDetails } from "./concepts";

describe("a price in a text", () => {
  it.each(["Only ₹ 50,000", "Rs. 4000 for the stage", "about 2 lakh", "মাত্র ৫০,০০০ টাকা", "INR 900", "costs 500/-", "$200", "2 লাখ"])("is seen in %s", (text) => {
    expect(mentionsPrice(text)).toBe(true);
  });
  it.each(["Three arches with 20 lamps", "12 round tables", "ফুলের 3টি তোরণ", "Stars in the hall", "লক্ষ তারার আলো"])("is not seen in %s", (text) => {
    expect(mentionsPrice(text)).toBe(false);
  });
});

describe("what leaves the app", () => {
  it("has no email, link, phone number or name of the customer", () => {
    const text = "I am Ananya Sen (ananya@example.com, +91 98300 12345 or 98300-12345). See www.example.com/me. ANANYA likes marigold.";
    const out = withoutPersonalDetails(text, ["Ananya Sen"]);
    for (const secret of ["nanya", "NANYA", "Sen", "example", "98300", "12345"]) expect(out).not.toContain(secret);
    expect(out).toContain("likes marigold");
  });
  it("keeps numbers that are no phone number, and words that only contain a name", () => {
    expect(withoutPersonalDetails("10,00,000 for 350 guests on 12 tables, Senior guests in front", ["Sen"])).toBe("10,00,000 for 350 guests on 12 tables, Senior guests in front");
  });
  it("takes out Bengali names and digits without touching the words around them", () => {
    expect(withoutPersonalDetails("আমি অনন্যা, ফোন ৯৮৩০০ ১২৩৪৫। অন্নপ্রাশনের সাজ চাই", ["অনন্যা সেন"])).toBe("আমি , ফোন । অন্নপ্রাশনের সাজ চাই");
  });
});

describe("notes for the plan", () => {
  it("leave out a whole line rather than cutting a word", () => {
    expect(linesUpTo(["abc", "x".repeat(20), "de"], 8)).toBe("abc\nde");
  });
});

describe("suitable pictures", () => {
  const item = (id: number, theme: string | null, category: string, eventType: string | null) => ({
    id,
    theme: theme ? { slug: theme } : null,
    categories: [{ slug: category }],
    eventType: eventType ? { slug: eventType } : null,
  });
  const items = [item(1, null, "catering", "wedding"), item(2, "royal", "lighting", null), item(3, null, "decoration", null), item(4, "royal", "decoration", "wedding"), item(5, "floral", "catering", null)];

  it("come from the same theme first, and nothing without a match is shown", () => {
    const found = suitablePictures(items, { theme: "royal", eventType: "wedding", categories: ["decoration"] });
    expect(found.map((x) => x.id)).toEqual([4, 2, 3, 1]);
    expect(suitablePictures(items, { theme: "", eventType: "", categories: [] })).toEqual([]);
  });
});
