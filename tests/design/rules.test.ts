import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Design rules that a linter cannot express (DESIGN-SYSTEM §2.1, §3.2, §5.1):
 * - `text-gold` only on dark surfaces (COL-02);
 * - no negative letter spacing (TYPE-03);
 * - no emoji used as icons (DES-02).
 */
const root = fileURLToPath(new URL("../../src/", import.meta.url));

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return files(full);
    return /\.(tsx|ts|css)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [full] : [];
  });
}

const sources = files(root).map((file) => ({
  file: path.relative(root, file),
  lines: readFileSync(file, "utf8").split(/\r?\n/),
}));

describe("design rules in source", () => {
  it("uses text-gold only on dark surfaces (forest/emerald or marked on-dark)", () => {
    const problems: string[] = [];
    for (const { file, lines } of sources) {
      lines.forEach((line, i) => {
        if (!/\btext-gold(?![-\w])/.test(line)) return;
        if (/^\s*(\*|\/\/|\/\*)/.test(line)) return; // comments may mention the class
        const context = `${lines[i - 1] ?? ""}\n${line}`;
        if (/surface-(forest|emerald)|bg-(forest|emerald)|on-dark/.test(context)) return;
        problems.push(`${file}:${i + 1}`);
      });
    }
    expect(problems, "text-gold on a light surface: use text-gold-ink, or mark the line on-dark").toEqual([]);
  });

  it("never uses negative letter spacing", () => {
    const problems: string[] = [];
    for (const { file, lines } of sources) {
      lines.forEach((line, i) => {
        if (/--tracking-(tight|tighter):\s*initial/.test(line)) return; // globals.css removes them
        if (/tracking-(tight|tighter)\b|-tracking-|letter-spacing:\s*-/.test(line)) problems.push(`${file}:${i + 1}`);
      });
    }
    expect(problems).toEqual([]);
  });

  it("never splits text into characters for animation (TYPE-04)", () => {
    // Bengali conjuncts break when split; animate words or lines with splitWords instead.
    const problems: string[] = [];
    for (const { file, lines } of sources) {
      lines.forEach((line, i) => {
        if (/^\s*(\*|\/\/|\/\*)/.test(line)) return;
        if (/\.split\((""|'')\)|\bSplitText\b|type:\s*["'][^"']*chars/.test(line)) problems.push(`${file}:${i + 1}`);
      });
    }
    expect(problems).toEqual([]);
  });

  it("does not use emoji as icons in components", () => {
    const emoji = /\p{Extended_Pictographic}/u;
    const problems: string[] = [];
    for (const { file, lines } of sources) {
      if (!file.endsWith(".tsx")) continue;
      lines.forEach((line, i) => {
        if (emoji.test(line.replace(/[©®™]/g, ""))) problems.push(`${file}:${i + 1}`);
      });
    }
    expect(problems).toEqual([]);
  });
});

describe("security rules in source", () => {
  it("never inserts HTML as text (SEC-08)", () => {
    const problems = sources.flatMap(({ file, lines }) =>
      lines.flatMap((line, i) => (/dangerouslySetInnerHTML|\.innerHTML\s*=/.test(line) ? [`${file}:${i + 1}`] : [])),
    );
    expect(problems).toEqual([]);
  });

  it("has no address that changes data on the strength of the sign-in cookie (SEC-06)", () => {
    // Changes go through server actions, where Next.js compares the website a request came from.
    // A route that must accept POST belongs here with what protects it instead of the cookie.
    const PROTECTED: Record<string, string> = {
      "app/api/dev-storage/[...key]/route.ts": "a signature for one file; answers 404 in production",
    };
    const changing = sources
      .filter(({ file, lines }) => {
        if (!/[\\/]route\.ts$/.test(file)) return false;
        return /export\s+(async\s+function|const|function)\s+(POST|PUT|PATCH|DELETE)\b/.test(lines.join("\n"));
      })
      .map(({ file }) => file.replaceAll("\\", "/"));
    expect(changing).toEqual(Object.keys(PROTECTED));
  });
});
