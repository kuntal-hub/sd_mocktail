import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { type CsvCell, CsvError, csvRupees, guardFormula, parseCsv, parseCsvTable, toCsv, unguardFormula } from "./csv";

const one = (cell: CsvCell) => toCsv([{ header: "h", value: () => cell }], [0]).slice("\uFEFFh\r\n".length, -2);

function problem(run: () => unknown): [string, number] {
  try {
    run();
  } catch (error) {
    if (error instanceof CsvError) return [error.problem, error.line];
    throw error;
  }
  throw new Error("expected a CsvError");
}

describe("writing", () => {
  it("writes a BOM, CRLF lines and only the quotes it needs", () => {
    const csv = toCsv(
      [
        { header: "Name", value: (r: { name: string; n: number }) => r.name },
        { header: "Guests, total", value: (r) => r.n },
      ],
      [
        { name: 'Rina "Didi" Sen', n: 350 },
        { name: "সর্ষে ইলিশ, ভাপা", n: 2 },
        { name: "two\nlines", n: 0 },
      ],
    );
    expect(csv).toBe(
      '\uFEFFName,"Guests, total"\r\n"Rina ""Didi"" Sen",350\r\n"সর্ষে ইলিশ, ভাপা",2\r\n"two\nlines",0\r\n',
    );
  });

  it.each(["=1+1", "+919830012345", "-2+3", "@SUM(A1)", "\t=1", "\r=1", "\n=1", "＝1", "＋1", "－1", "＠x"])(
    "disarms %j",
    (text) => {
      expect(guardFormula(text)).toBe(`'${text}`);
      expect(parseCsv(one(text))[0]?.cells).toEqual([`'${text}`]);
      expect(unguardFormula(`'${text}`)).toBe(text);
    },
  );

  it("disarms headers as well", () => {
    expect(toCsv([{ header: "=x", value: () => 1 }], [])).toBe("\uFEFF'=x\r\n");
  });

  it("leaves ordinary text alone, also when removing the guard", () => {
    expect(one("Biryani = best")).toBe("Biryani = best");
    expect(unguardFormula("'quoted'")).toBe("'quoted'");
  });

  it("writes real numbers and money as numbers, also below zero", () => {
    expect(one(-5)).toBe("-5");
    expect(one(csvRupees(-114_005))).toBe("-1140.05");
    expect(one(csvRupees(5))).toBe("0.05");
    expect(one(csvRupees(11_400_000))).toBe("114000.00");
    expect(() => one(Number.NaN)).toThrow(RangeError);
    expect(() => one({ csvNumber: "=1" })).toThrow(RangeError);
    expect(() => csvRupees(1.5)).toThrow(RangeError);
  });

  it("leaves a missing value empty instead of writing 0", () => {
    expect(one(null)).toBe("");
    expect(one(undefined)).toBe("");
    expect(one(csvRupees(null))).toBe("");
    expect(one(true)).toBe("yes");
    expect(one(new Date(0))).toBe("1970-01-01T00:00:00.000Z");
  });
});

describe("reading", () => {
  it("reads quotes, commas, line breaks, a BOM and Bengali text", () => {
    const csv = '\uFEFFname,note\r\n"কষা মাংস, ঝাল","says ""hot"""\r\n"two\r\nlines",ক্ষীর\n\nlast,';
    expect(parseCsv(csv)).toEqual([
      { line: 1, cells: ["name", "note"] },
      { line: 2, cells: ["কষা মাংস, ঝাল", 'says "hot"'] },
      { line: 3, cells: ["two\r\nlines", "ক্ষীর"] },
      { line: 6, cells: ["last", ""] },
    ]);
  });

  it("accepts all three kinds of line ending", () => {
    for (const end of ["\n", "\r\n", "\r"]) {
      expect(parseCsv(`a,b${end}c,d${end}`).map((r) => [r.line, ...r.cells])).toEqual([[1, "a", "b"], [2, "c", "d"]]);
    }
  });

  it("refuses anything doubtful and says on which line", () => {
    expect(problem(() => parseCsv('a\n"open'))).toEqual(["unclosed_quote", 2]);
    expect(problem(() => parseCsv('a\nb"c'))).toEqual(["stray_quote", 2]);
    expect(problem(() => parseCsv('a\n"b"c'))).toEqual(["text_after_quote", 2]);
  });

  it("gives back exactly what was written", () => {
    const text = fc.string({ unit: fc.constantFrom("a", "ক্ষ", ",", '"', "\n", "\r\n", " ", "=", "-", "'", "₹") });
    fc.assert(
      fc.property(fc.array(fc.tuple(text, text), { minLength: 1, maxLength: 6 }), (rows) => {
        const csv = toCsv([{ header: "a", value: (r: [string, string]) => r[0] }, { header: "b", value: (r) => r[1] }], rows);
        expect(parseCsv(csv).slice(1).map((r) => r.cells)).toEqual(rows.map((r) => r.map(guardFormula)));
      }),
    );
  });
});

describe("tables with named columns", () => {
  it("finds columns by name in any order and ignores the rest", () => {
    const rows = parseCsvTable("Category, NAME ,extra\nFish, Ilish ,x\n", ["name", "category"]);
    expect(rows).toEqual([{ line: 2, values: { name: "Ilish", category: "Fish" } }]);
  });

  it("refuses missing or doubled columns, short rows and empty files", () => {
    expect(problem(() => parseCsvTable("a\n1", ["b"]))).toEqual(["missing_header", 1]);
    expect(problem(() => parseCsvTable("a,A\n1,2", ["a"]))).toEqual(["duplicate_header", 1]);
    expect(problem(() => parseCsvTable("a,b\n1,2\n1", ["a"]))).toEqual(["wrong_cell_count", 3]);
    expect(problem(() => parseCsvTable("\n\n", ["a"]))).toEqual(["empty_file", 1]);
  });
});
