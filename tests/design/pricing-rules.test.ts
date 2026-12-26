import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/** Rules about where prices and costs may live (§9, HON-04), checked on the source itself. */
const root = fileURLToPath(new URL("../../", import.meta.url));
const files = ["src", "scripts", "e2e"].flatMap((dir) =>
  readdirSync(path.join(root, dir), { recursive: true, encoding: "utf8" })
    .filter((f) => /\.tsx?$/.test(f))
    .map((f) => `${dir}/${f.replaceAll("\\", "/")}`),
);
const importers = (pattern: RegExp) => files.filter((f) => pattern.test(readFileSync(path.join(root, f), "utf8")));

// Reads every source file, which takes longer while other checks run beside it.
describe("pricing", { timeout: 30_000 }, () => {
  it("uses the invented figures of §9.7 in tests only", () => {
    const users = importers(/from "[^"]*pricing\/test-config"|from "\.\/test-config"/);
    expect(users.length).toBeGreaterThan(3);
    expect(users.filter((f) => !/\.test\.tsx?$/.test(f))).toEqual([]);
  });

  it("keeps the cost calculation out of anything a browser could load", () => {
    expect(readFileSync(path.join(root, "src/core/pricing/cost.ts"), "utf8")).toMatch(/^import "server-only";/);
    expect(readFileSync(path.join(root, "src/core/pricing/index.ts"), "utf8")).not.toMatch(/from "\.\/cost"/);
    const clients = importers(/^"use client"/m);
    expect(clients.filter((f) => /pricing\/cost"/.test(readFileSync(path.join(root, f), "utf8")))).toEqual([]);
  });
});
