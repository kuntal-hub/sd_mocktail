import { describe, expect, it } from "vitest";
import { type z } from "zod";
import {
  email,
  localDate,
  normaliseIndianMobile,
  optionalText,
  phoneIN,
  positiveCount,
  requiredText,
  rupeesInput,
} from "./validation";

function firstMessage(schema: z.ZodType, value: unknown): string | undefined {
  const r = schema.safeParse(value);
  return r.success ? undefined : r.error.issues[0]?.message;
}

describe("shared validation (§19.4)", () => {
  it("rejects an empty form field with a translated key", () => {
    expect(firstMessage(requiredText(), "")).toBe("validation.required");
    expect(firstMessage(requiredText(), "   ")).toBe("validation.required");
    expect(firstMessage(requiredText(), undefined)).toBe("validation.required");
    expect(firstMessage(requiredText(5), "toolong")).toBe("validation.tooLong");
  });

  it("normalises Indian mobile numbers and rejects invalid ones", () => {
    expect(normaliseIndianMobile("98300 12345")).toBe("+919830012345");
    expect(normaliseIndianMobile("+91-98300-12345")).toBe("+919830012345");
    expect(normaliseIndianMobile("09830012345")).toBe("+919830012345");
    expect(normaliseIndianMobile("919830012345")).toBe("+919830012345");
    expect(normaliseIndianMobile("5830012345")).toBeNull();
    expect(normaliseIndianMobile("98300")).toBeNull();
    expect(phoneIN.parse(" 98300 12345 ")).toBe("+919830012345");
    expect(firstMessage(phoneIN, "12345")).toBe("validation.phone");
    expect(firstMessage(phoneIN, "")).toBe("validation.required");
  });

  it("rejects invalid dates", () => {
    expect(localDate.parse("2026-12-22")).toBe("2026-12-22");
    expect(firstMessage(localDate, "2026-02-30")).toBe("validation.date");
    expect(firstMessage(localDate, "")).toBe("validation.required");
  });

  it("rejects negative, zero and fractional quantities", () => {
    expect(positiveCount().parse("150")).toBe(150);
    expect(firstMessage(positiveCount(), -1)).toBe("validation.negative");
    expect(firstMessage(positiveCount(), 0)).toBe("validation.zero");
    expect(firstMessage(positiveCount(), 2.5)).toBe("validation.wholeNumber");
    expect(firstMessage(positiveCount(), "abc")).toBe("validation.number");
    expect(firstMessage(positiveCount(100), 101)).toBe("validation.tooLarge");
  });

  it("parses money input to paise", () => {
    expect(rupeesInput.parse("1,14,000")).toBe(11_400_000);
    expect(firstMessage(rupeesInput, "-5")).toBe("validation.money");
  });

  it("lower-cases email and turns blank optional text into undefined", () => {
    expect(email.parse(" Name@Example.COM ")).toBe("name@example.com");
    expect(firstMessage(email, "not-an-email")).toBe("validation.email");
    expect(optionalText().parse("  ")).toBeUndefined();
    expect(optionalText().parse(" note ")).toBe("note");
  });
});
