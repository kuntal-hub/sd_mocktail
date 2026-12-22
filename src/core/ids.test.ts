import { describe, expect, it } from "vitest";
import { counterKey, formatReadableNumber, parseReadableNumber } from "./ids";

describe("readable numbers (§4.4)", () => {
  it("formats every kind", () => {
    expect(formatReadableNumber({ kind: "ENQ", year: 2026, seq: 1 })).toBe("SD-ENQ-2026-0001");
    expect(formatReadableNumber({ kind: "BK", year: 2026, seq: 1 })).toBe("SD-BK-2026-0001");
    expect(formatReadableNumber({ kind: "QT", year: 2026, seq: 1, revision: 2 })).toBe(
      "SD-QT-2026-0001-R2",
    );
    expect(formatReadableNumber({ kind: "RC", year: 2026, seq: 42 })).toBe("SD-RC-2026-0042");
    expect(formatReadableNumber({ kind: "EX", year: 2027, seq: 9999 })).toBe("SD-EX-2027-9999");
    expect(formatReadableNumber({ kind: "VP", year: 2027, seq: 10000 })).toBe("SD-VP-2027-10000");
    expect(formatReadableNumber({ kind: "TS", year: 2026, seq: 7 })).toBe("SD-TS-2026-0007");
  });

  it("refuses invalid parts", () => {
    expect(() => formatReadableNumber({ kind: "BK", year: 2026, seq: 0 })).toThrow(RangeError);
    expect(() => formatReadableNumber({ kind: "BK", year: 2026, seq: 1, revision: 2 })).toThrow(
      RangeError,
    );
    expect(() => formatReadableNumber({ kind: "QT", year: 2026, seq: 1, revision: 0 })).toThrow(
      RangeError,
    );
    // @ts-expect-error unknown kind
    expect(() => formatReadableNumber({ kind: "XX", year: 2026, seq: 1 })).toThrow(RangeError);
  });

  it("parses what people paste, including lower case and spaces", () => {
    expect(parseReadableNumber(" sd-bk-2026-0001 ")).toEqual({ kind: "BK", year: 2026, seq: 1 });
    expect(parseReadableNumber("SD-QT-2026-0012-R3")).toEqual({
      kind: "QT",
      year: 2026,
      seq: 12,
      revision: 3,
    });
    expect(parseReadableNumber("SD-BK-2026-0001-R2")).toBeNull();
    expect(parseReadableNumber("SD-BK-2026-1")).toBeNull();
    expect(parseReadableNumber("SD-BK-2026-0000")).toBeNull();
    expect(parseReadableNumber("BK-2026-0001")).toBeNull();
  });

  it("round-trips", () => {
    for (const n of [
      { kind: "ENQ", year: 2026, seq: 5 },
      { kind: "QT", year: 2030, seq: 123, revision: 4 },
    ] as const) {
      expect(parseReadableNumber(formatReadableNumber(n))).toEqual(n);
    }
  });

  it("builds counter keys per business, kind and year", () => {
    expect(counterKey("65A1B2C3D4E5F60718293A4B", "BK", 2026)).toBe(
      "65a1b2c3d4e5f60718293a4b:BK:2026",
    );
    expect(() => counterKey("not-an-id", "BK", 2026)).toThrow(RangeError);
  });
});
