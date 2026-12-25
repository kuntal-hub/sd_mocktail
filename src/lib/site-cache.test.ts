import { afterEach, beforeEach, expect, test, vi } from "vitest";

const calls: string[] = [];
const later: (() => Promise<void>)[] = [];
vi.mock("next/cache", () => ({
  refresh: () => void calls.push("refresh"),
  updateTag: (tag: string) => void calls.push(`now ${tag}`),
  revalidateTag: (tag: string, profile: unknown) => void calls.push(`again ${tag} ${JSON.stringify(profile)}`),
}));
vi.mock("next/server", () => ({ after: (work: () => Promise<void>) => void later.push(work) }));

import { changed } from "./site-cache";

beforeEach(() => {
  calls.length = 0;
  later.length = 0;
  vi.useFakeTimers();
  vi.stubEnv("NEXT_RUNTIME", "nodejs");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

test("a change is shown at once, and pages that were being made meanwhile are thrown away afterwards (D-126)", async () => {
  changed("gallery", "themes");
  expect(calls).toEqual(["now gallery", "now themes", "refresh"]);

  const second = later[0]!();
  await vi.advanceTimersByTimeAsync(4_900);
  expect(calls).toHaveLength(3); // too early: such a page may not be finished yet
  await vi.advanceTimersByTimeAsync(200);
  await second;
  expect(calls.slice(3)).toEqual(['again gallery {"expire":0}', 'again themes {"expire":0}']);
});

test("outside a request there is no second round", () => {
  vi.stubEnv("NEXT_RUNTIME", "");
  changed("gallery");
  expect(later).toHaveLength(0);
});
