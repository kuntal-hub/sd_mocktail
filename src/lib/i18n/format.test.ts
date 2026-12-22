import { describe, expect, it } from "vitest";
import { formatters, pickL10n } from "./format";

describe("formatters", () => {
  it("formats money and numbers with Western digits in Bengali", () => {
    const bn = formatters("bn");
    expect(bn.money(11_400_000)).toBe("₹1,14,000");
    expect(bn.number(114000)).toBe("1,14,000");
    expect(bn.date("2026-12-22")).not.toMatch(/[০-৯]/);
    expect(formatters("en").number(1234567)).toBe("12,34,567");
  });

  it("falls back to English when Bengali catalogue text is missing", () => {
    expect(pickL10n({ en: "Fuchka", bn: "ফুচকা" }, "bn")).toBe("ফুচকা");
    expect(pickL10n({ en: "Fuchka" }, "bn")).toBe("Fuchka");
    expect(pickL10n({ en: "Fuchka", bn: "  " }, "bn")).toBe("Fuchka");
    expect(pickL10n({ en: "Fuchka", bn: "ফুচকা" }, "en")).toBe("Fuchka");
    expect(pickL10n(null, "en")).toBe("");
  });
});
