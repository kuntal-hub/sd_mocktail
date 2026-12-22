import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { namespaces } from "@/lib/i18n/messages";

/**
 * LANG-01 / §19.5: English and Bengali message files must have identical keys and placeholders,
 * and every file must be registered as a namespace.
 */
const dir = fileURLToPath(new URL("../../messages/", import.meta.url));

function load(locale: string, ns: string): Record<string, unknown> {
  return JSON.parse(readFileSync(`${dir}${locale}/${ns}.json`, "utf8")) as Record<string, unknown>;
}

function flatten(obj: Record<string, unknown>, prefix = ""): Map<string, string> {
  const out = new Map<string, string>();
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      for (const [kk, vv] of flatten(v as Record<string, unknown>, key)) out.set(kk, vv);
    } else {
      out.set(key, String(v));
    }
  }
  return out;
}

/** Top-level ICU argument names, e.g. "{count, plural, …} {amount}" → ["amount", "count"]. */
function placeholders(message: string): string[] {
  const names = new Set<string>();
  let depth = 0;
  for (let i = 0; i < message.length; i++) {
    const ch = message[i];
    if (ch === "{") {
      if (depth === 0) {
        const m = /^\{\s*([A-Za-z0-9_]+)/.exec(message.slice(i));
        if (m?.[1]) names.add(m[1]);
      }
      depth++;
    } else if (ch === "}") {
      depth--;
    }
  }
  return [...names].sort();
}

describe("translation files", () => {
  it("register every message file as a namespace, in both languages", () => {
    for (const locale of ["en", "bn"]) {
      const files = readdirSync(`${dir}${locale}`)
        .filter((f) => f.endsWith(".json"))
        .map((f) => f.replace(/\.json$/, ""))
        .sort();
      expect(files).toEqual([...namespaces].sort());
    }
  });

  for (const ns of namespaces) {
    it(`${ns}.json has the same keys and placeholders in English and Bengali`, () => {
      const en = flatten(load("en", ns));
      const bn = flatten(load("bn", ns));
      expect([...bn.keys()].sort()).toEqual([...en.keys()].sort());
      for (const [key, text] of en) {
        expect(placeholders(bn.get(key) ?? ""), `${ns}.${key}`).toEqual(placeholders(text));
        expect(text.trim(), `${ns}.${key} (en) is empty`).not.toBe("");
        expect((bn.get(key) ?? "").trim(), `${ns}.${key} (bn) is empty`).not.toBe("");
      }
    });
  }

  it("uses Western digits in Bengali text (§4.3)", () => {
    for (const ns of namespaces) {
      for (const [key, text] of flatten(load("bn", ns))) {
        expect(/[০-৯]/.test(text), `${ns}.${key}`).toBe(false);
      }
    }
  });
});
