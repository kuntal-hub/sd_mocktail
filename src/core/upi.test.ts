import { describe, expect, it } from "vitest";
import { upiPayLink } from "./upi";

const request = { id: "sdmocktail@okbank", name: "SD Mocktail & Event Management", amountPaise: 50_000_00, note: "SD-BK-2026-000001" };

describe("upiPayLink", () => {
  it("is the standard address with everything filled in (D-072)", () => {
    expect(upiPayLink(request)).toBe(
      "upi://pay?pa=sdmocktail@okbank&pn=SD%20Mocktail%20%26%20Event%20Management&am=50000.00&cu=INR&tn=SD-BK-2026-000001",
    );
  });

  it("writes paise with two digits and never rounds", () => {
    expect(upiPayLink({ ...request, amountPaise: 1_05 })).toContain("&am=1.05&");
    expect(upiPayLink({ ...request, amountPaise: 99_999_99 })).toContain("&am=99999.99&");
  });

  it("refuses to ask for nothing or for a part of a paisa", () => {
    expect(() => upiPayLink({ ...request, amountPaise: 0 })).toThrow(RangeError);
    expect(() => upiPayLink({ ...request, amountPaise: 1.5 })).toThrow();
  });
});
