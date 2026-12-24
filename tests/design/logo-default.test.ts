import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_LOGO_OPTION } from "@/config/brand";

/**
 * LOGO-06: the icons and share image the site serves must be the chosen option's files. Changing
 * DEFAULT_LOGO_OPTION without running `pnpm brand:build` fails here.
 */
const root = process.cwd();
const chosen = `public/brand/option-${DEFAULT_LOGO_OPTION}`;

const served: [string, string][] = [
  ["src/app/icon.svg", "icon.svg"],
  ["src/app/favicon.ico", "favicon.ico"],
  ["src/app/apple-icon.png", "apple-touch-icon.png"],
  ["src/app/[locale]/opengraph-image.png", "share-image.png"],
  ["public/brand/icon-192.png", "icon-192.png"],
  ["public/brand/icon-512.png", "icon-512.png"],
  ["public/brand/icon-maskable-512.png", "icon-maskable-512.png"],
];

describe("chosen logo", () => {
  it("is option 3, Rim mark (chosen by the user, D-090)", () => {
    expect(DEFAULT_LOGO_OPTION).toBe(3);
  });

  it.each(served)("%s is the chosen option's file", (file, source) => {
    const live = readFileSync(path.join(root, file));
    const expected = readFileSync(path.join(root, chosen, source));
    expect(live.equals(expected)).toBe(true);
  });
});
