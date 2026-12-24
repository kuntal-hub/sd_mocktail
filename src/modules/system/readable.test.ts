import { describe, expect, it } from "vitest";
import { plainWords, readableChanges } from "./readable";

describe("plainWords", () => {
  it.each([
    ["customer.personal_details_removed", "Customer personal details removed"],
    ["defaultAdvancePercentBp", "Default advance percent"],
    ["ratePaise", "Rate"],
    ["logo.mediaAssetId", "Logo picture"],
    ["address.en", "Address in English"],
    ["name.bn", "Name in Bengali"],
  ])("%s", (key, expected) => expect(plainWords(key)).toBe(expected));
});

describe("readableChanges", () => {
  it("leaves out what reads the same before and after", () => {
    expect(readableChanges([{ field: "address", from: undefined, to: null }, { field: "email", from: null, to: "" }])).toEqual([]);
  });

  it("writes lists and records as words, without code", () => {
    const to = [
      { close: "20:00", closed: false, day: 1, open: "10:00" },
      { close: null, closed: true, day: 0, open: null },
    ];
    expect(readableChanges([{ field: "hours", from: [], to }])).toEqual([
      { field: "Hours", from: "empty", to: "Monday, close 20:00, open 10:00; Sunday, closed" },
    ]);
  });

  it("writes percentages, amounts and pictures as the owner knows them", () => {
    const [a, b] = ["6b2d72ca3d92531e8307db29", "6b2d72ca3d92531e8307db30"];
    expect(
      readableChanges([
        { field: "defaultAdvancePercentBp", from: 3000, to: 5000 },
        { field: "ratePaise", from: null, to: 50_000 },
        { field: "logo.mediaAssetId", from: null, to: a },
        { field: "logo.mediaAssetId", from: a, to: b },
      ]),
    ).toEqual([
      { field: "Default advance percent", from: "30%", to: "50%" },
      { field: "Rate", from: "empty", to: "₹500" },
      { field: "Logo picture", from: "empty", to: "uploaded picture" },
      { field: "Logo picture", from: "uploaded picture", to: "another picture" },
    ]);
  });

  it("keeps zero and no visible, and shortens long text", () => {
    expect(readableChanges([{ field: "a", from: 0, to: 5 }, { field: "b", from: true, to: false }])).toEqual([
      { field: "A", from: "0", to: "5" },
      { field: "B", from: "yes", to: "no" },
    ]);
    expect(readableChanges([{ field: "a", from: "", to: "x".repeat(500) }])[0]!.to.length).toBeLessThan(210);
  });
});
