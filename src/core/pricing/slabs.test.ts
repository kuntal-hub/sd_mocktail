import { describe, expect, it } from "vitest";
import { checkSlabs, findSlab, slabLabel } from "./slabs";

const slabs = (...ranges: [number, number | null][]) => ranges.map(([min, max], i) => ({ key: `s${i}`, min, max }));

describe("checkSlabs (§9.2)", () => {
  it("accepts ranges that follow each other and end open", () => {
    expect(checkSlabs(slabs([1, 6], [7, 10], [11, null]))).toEqual([]);
    expect(checkSlabs(slabs([1, null]))).toEqual([]);
  });

  it.each([
    ["a gap", slabs([1, 6], [8, null]), [{ index: 1, problem: "GAP", expected: 7 }]],
    ["an overlap", slabs([1, 6], [6, null]), [{ index: 1, problem: "OVERLAP", expected: 7 }]],
    ["an inverted range", slabs([1, 6], [7, 5], [6, null]), [{ index: 1, problem: "INVERTED", expected: 7 }]],
    ["a start other than 1", slabs([2, 6], [7, null]), [{ index: 0, problem: "START", expected: 1 }]],
    ["an end that is not open", slabs([1, 6], [7, 10]), [{ index: 1, problem: "END", expected: null }]],
    ["an open range in the middle", slabs([1, null], [7, null]), [{ index: 0, problem: "OPEN_MIDDLE", expected: null }]],
    ["no ranges", [], [{ index: 0, problem: "NONE", expected: null }]],
    ["broken numbers", slabs([1, 2.5], [0, null]), [{ index: 0, problem: "NUMBER", expected: null }, { index: 1, problem: "NUMBER", expected: null }]],
  ])("refuses %s", (_, list, problems) => {
    expect(checkSlabs(list)).toEqual(problems);
  });
});

it("finds the slab at both of its ends", () => {
  const list = slabs([1, 6], [7, 10], [11, null]);
  expect([1, 6, 7, 10, 11, 5000].map((n) => findSlab(list, n)?.key)).toEqual(["s0", "s0", "s1", "s1", "s2", "s2"]);
  expect([0, -3].map((n) => findSlab(list, n))).toEqual([null, null]);
});

it("labels slabs the way people read them", () => {
  expect(slabs([1, 6], [7, 7], [8, null]).map(slabLabel)).toEqual(["1–6", "7", "8+"]);
});
