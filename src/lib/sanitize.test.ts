import { describe, expect, it } from "vitest";
import { cleanText, digitsOnly, escapeRegExp, searchKey } from "./sanitize";

/** The Bengali conjunct test string used across the project (§18.3). */
const BENGALI = "অন্নপ্রাশন, ক্ষীর, শ্রাদ্ধ, স্বাগতম, রঞ্জন, জ্ঞান";

describe("cleanText (SEC-08)", () => {
  it("strips markup and control characters", () => {
    expect(cleanText("<b>Hello</b> <script>x()</script>world")).toBe("Hello x()world");
    expect(cleanText("a\u0000b\u0007c")).toBe("abc");
    expect(cleanText("<!-- hidden -->visible")).toBe("visible");
  });

  it("keeps a lone less-than sign that is not a tag", () => {
    expect(cleanText("guests < 100")).toBe("guests < 100");
  });

  it("collapses whitespace on one line, or keeps paragraphs when multiline", () => {
    expect(cleanText("  a \n\t b  ")).toBe("a b");
    expect(cleanText("line 1\r\n\r\n\r\n\r\nline 2  ", { multiline: true })).toBe("line 1\n\nline 2");
  });

  it("leaves Bengali conjuncts intact, including ZWJ/ZWNJ", () => {
    expect(cleanText(BENGALI)).toBe(BENGALI.normalize("NFC"));
    const withJoiners = "র\u200D্য া\u200C";
    expect(cleanText(withJoiners)).toBe(withJoiners);
  });

  it("limits length without splitting surrogate pairs", () => {
    expect(cleanText("abcdef", { maxLength: 3 })).toBe("abc");
    expect(cleanText("😀😀😀", { maxLength: 2 })).toBe("😀😀");
  });
});

describe("search helpers", () => {
  it("builds search keys and digit strings", () => {
    expect(searchKey("  Roy   Family ")).toBe("roy family");
    expect(searchKey("Café")).toBe("cafe");
    expect(digitsOnly("+91 98300-12345")).toBe("919830012345");
    expect(escapeRegExp("a.b*c")).toBe("a\\.b\\*c");
  });
});
