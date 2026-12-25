import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ownerMessages } from "@/components/admin/owner-messages";
import { forbiddenInText } from "../setup/forbidden";

const src = fileURLToPath(new URL("../../src/", import.meta.url));
const messages = fileURLToPath(new URL("../../messages/", import.meta.url));

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? files(full) : [full];
  });
}

describe("messages for the owner only", () => {
  const code = files(src)
    .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) && !f.endsWith("owner-messages.ts"))
    .map((f) => readFileSync(f, "utf8"))
    .join("\n");

  it("has a text for every money error the code uses, and no unused one", () => {
    const names = [/["'`]money\.errors\.(\w+)["'`]/g, /moneyError\(\s*(?:[^()"]*\? )?"(\w+)"/g, /: "(alreadyVoid|billAttached)"\)/g];
    const used = new Set(names.flatMap((pattern) => [...code.matchAll(pattern)].map((m) => m[1])));
    expect([...used].sort()).toEqual(Object.keys(ownerMessages.money.errors).sort());
  });

  it("has a text for every workflow refusal", () => {
    const used = new Set([...code.matchAll(/refuse\("(\w+)"\)/g)].map((m) => m[1]));
    expect([...used].sort()).toEqual(Object.keys(ownerMessages.workflow.errors).sort());
  });

  it("sends no private word to public pages in the names of messages (SEC-03)", () => {
    // Every file in messages/ can end up in the source of a page that anyone can read.
    for (const file of files(messages)) {
      expect(forbiddenInText(readFileSync(file, "utf8")), path.relative(messages, file)).toEqual([]);
    }
  });
});
