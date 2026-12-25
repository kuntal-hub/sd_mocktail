import type { Slab } from "./types";

/** What is wrong with a list of ranges, for the slab editor (§9.2). `index` is the row to look at. */
export interface SlabProblem {
  index: number;
  problem: "NONE" | "NUMBER" | "START" | "INVERTED" | "GAP" | "OVERLAP" | "OPEN_MIDDLE" | "END";
  /** the number that belongs in the row's "from" field, when there is one */
  expected: number | null;
}

/** Ranges must start at 1, follow each other without gaps or overlaps, and the last one must be open. */
export function checkSlabs(slabs: readonly Pick<Slab, "min" | "max">[]): SlabProblem[] {
  if (slabs.length === 0) return [{ index: 0, problem: "NONE", expected: null }];
  const isCount = (n: number) => Number.isSafeInteger(n) && n >= 1;
  const broken = slabs.flatMap((s, index) =>
    isCount(s.min) && (s.max === null || isCount(s.max)) ? [] : [{ index, problem: "NUMBER" as const, expected: null }],
  );
  if (broken.length > 0) return broken;

  const problems: SlabProblem[] = [];
  let expected: number | null = 1;
  for (const [index, { min, max }] of slabs.entries()) {
    const last = index === slabs.length - 1;
    if (max !== null && max < min) {
      // The rows after an inverted one cannot be judged until it is corrected.
      problems.push({ index, problem: "INVERTED", expected });
      return problems;
    }
    if (expected !== null && min !== expected) {
      problems.push({ index, problem: index === 0 ? "START" : min > expected ? "GAP" : "OVERLAP", expected });
    }
    if (max === null && !last) {
      problems.push({ index, problem: "OPEN_MIDDLE", expected: null });
      return problems;
    }
    if (last && max !== null) problems.push({ index, problem: "END", expected: null });
    expected = max === null ? null : max + 1;
  }
  return problems;
}

export function findSlab<S extends Pick<Slab, "min" | "max">>(slabs: readonly S[], count: number): S | null {
  return slabs.find((s) => count >= s.min && (s.max === null || count <= s.max)) ?? null;
}

/** "7–10", "19+" */
export function slabLabel({ min, max }: Pick<Slab, "min" | "max">): string {
  return max === null ? `${min}+` : min === max ? String(min) : `${min}–${max}`;
}
