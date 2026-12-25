import { describe, expect, it } from "vitest";
import { formatDate } from "./dates";

describe("Bengali month names", () => {
  it("have one spelling, whichever version of the names the computer carries", () => {
    expect(formatDate("2027-01-20", "bn", "long")).toContain("জানুয়ারি".normalize("NFC"));
    expect(formatDate("2027-02-20", "bn", "full")).toContain("ফেব্রুয়ারি".normalize("NFC"));
  });
});
