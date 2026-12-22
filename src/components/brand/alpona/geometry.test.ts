import { describe, expect, it } from "vitest";
import { cornerPaths, dividerMotif, meniscusPaths, petalRing, rosettePaths } from "./geometry";

const all = [rosettePaths(), dividerMotif(), cornerPaths()].flatMap((p) => [p.lines, p.dots]);

describe("alpona geometry", () => {
  it("produces finite numbers only", () => {
    for (const d of [...all, ...Object.values(meniscusPaths())]) {
      expect(d).not.toMatch(/NaN|Infinity|undefined/);
      expect(d.length).toBeGreaterThan(10);
    }
  });

  it("draws one closed petal per step", () => {
    const ring = petalRing(60, 60, 8, 10, 20);
    expect(ring.match(/M/g)).toHaveLength(8);
    expect(ring.match(/Z/g)).toHaveLength(8);
  });

  it("is symmetric: the rosette's first petal points straight up", () => {
    const first = petalRing(60, 60, 8, 10, 20).split("Z")[0]!;
    expect(first.startsWith("M60 50")).toBe(true);
  });
});
