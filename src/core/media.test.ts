import { describe, expect, it } from "vitest";
import { acceptsType, sniffType } from "./media";

const bytes = (...b: (number | string)[]) =>
  new Uint8Array(b.flatMap((x) => (typeof x === "string" ? [...x].map((c) => c.charCodeAt(0)) : [x])));

describe("sniffType", () => {
  it("recognises allowed files by content", () => {
    expect(sniffType(bytes("%PDF-1.7"))).toBe("application/pdf");
    expect(sniffType(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("image/jpeg");
    expect(sniffType(bytes(0x89, "PNG", 0x0d, 0x0a, 0x1a, 0x0a))).toBe("image/png");
    expect(sniffType(bytes("RIFF", 0, 0, 0, 0, "WEBP"))).toBe("image/webp");
  });

  it("does not trust scripts, other RIFF files or short files", () => {
    for (const head of ["<svg onload=", "<!DOCTYPE html>", "MZ", "RIFF....WAVE", "%PD", ""]) {
      expect(sniffType(bytes(head)), head).toBeNull();
    }
  });
});

describe("acceptsType", () => {
  it("keeps SVG out everywhere and PDFs out of logos", () => {
    expect(acceptsType("logo", "image/svg+xml")).toBe(false);
    expect(acceptsType("vendor_document", "image/svg+xml")).toBe(false);
    expect(acceptsType("logo", "application/pdf")).toBe(false);
    expect(acceptsType("vendor_document", "application/pdf")).toBe(true);
  });
});
