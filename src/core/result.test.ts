import { describe, expect, it } from "vitest";
import { z } from "zod";
import { AppError, defaultMessageKey, ERROR_CODES, notFound } from "./errors";
import { fail, fromZodError, ok, toResult } from "./result";

describe("AppError", () => {
  it("gives every code a translation key", () => {
    expect(defaultMessageKey("NOT_FOUND")).toBe("errors.notFound");
    expect(defaultMessageKey("ILLEGAL_TRANSITION")).toBe("errors.illegalTransition");
    for (const code of ERROR_CODES) expect(defaultMessageKey(code)).toMatch(/^errors\.[a-z][A-Za-z]+$/);
  });

  it("keeps field errors and values", () => {
    const e = new AppError("RATE_LIMITED", { values: { minutes: 5 } });
    expect(e.code).toBe("RATE_LIMITED");
    expect(e.values).toEqual({ minutes: 5 });
    expect(notFound().messageKey).toBe("errors.notFound");
  });
});

describe("Result (D-050)", () => {
  it("wraps success and expected failure", async () => {
    expect(ok(1)).toEqual({ ok: true, data: 1 });
    expect(fail(notFound())).toEqual({
      ok: false,
      error: { code: "NOT_FOUND", messageKey: "errors.notFound" },
    });
    await expect(toResult(async () => 5)).resolves.toEqual({ ok: true, data: 5 });
    await expect(
      toResult(async () => {
        throw new AppError("CONFLICT");
      }),
    ).resolves.toMatchObject({ ok: false, error: { code: "CONFLICT" } });
  });

  it("re-throws unexpected errors for the error boundary", async () => {
    await expect(
      toResult(async () => {
        throw new Error("database down");
      }),
    ).rejects.toThrow("database down");
  });

  it("maps Zod issues to field-level translation keys", async () => {
    const schema = z.object({
      name: z.string().min(1, "validation.required"),
      guests: z.number().min(1, "validation.zero"),
      address: z.object({ pin: z.string().length(6) }),
    });
    const parsed = schema.safeParse({ name: "", guests: 0, address: { pin: "1" } });
    expect(parsed.success).toBe(false);
    if (parsed.success) return;
    const err = fromZodError(parsed.error);
    expect(err.code).toBe("VALIDATION");
    expect(err.fieldErrors).toEqual({
      name: "validation.required",
      guests: "validation.zero",
      "address.pin": "validation.invalid",
    });
    await expect(
      toResult(async () => schema.parse({ name: "", guests: 1, address: { pin: "123456" } })),
    ).resolves.toMatchObject({ ok: false, error: { fieldErrors: { name: "validation.required" } } });
  });
});
