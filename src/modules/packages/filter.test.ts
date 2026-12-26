import { describe, expect, it } from "vitest";
import { budgetOf, matches, readFilter, suitsGuests } from "./filter";
import type { PublicPackage } from "./queries";

const none = { event: "", category: "", guests: 0, budget: "" } as const;
const pkg = (over: Partial<PublicPackage> = {}): PublicPackage => ({
  id: "1",
  slug: "a",
  name: { en: "A", bn: "A" },
  description: { en: "", bn: "" },
  category: "classic",
  eventTypes: [],
  images: [],
  featured: false,
  cateringOnly: true,
  cateringType: "COMPLETE",
  guests: 300,
  minGuests: null,
  maxGuests: null,
  price: { status: "PRICED", totalPaise: 13_500_000 },
  servicesValuePaise: null,
  dishes: 0,
  menu: [],
  changeable: ["guests"],
  services: [],
  suggested: [],
  inclusions: [],
  exclusions: [],
  terms: { en: "", bn: "" },
  ...over,
});

describe("the price range of a package", () => {
  const range = (totalPaise: number) => budgetOf({ status: "PRICED", totalPaise });
  it("has no gap and no overlap", () => {
    expect([9_999_999, 10_000_000, 30_000_000, 30_000_001, 50_000_000, 100_000_000, 100_000_001].map(range)).toEqual([
      "under-1l",
      "1-3l",
      "1-3l",
      "3-5l",
      "3-5l",
      "5-10l",
      "over-10l",
    ]);
  });
  it("puts a missing or partly missing price nowhere else than on request", () => {
    expect(budgetOf({ status: "ON_REQUEST", totalPaise: null })).toBe("on-request");
    expect(budgetOf({ status: "PARTIAL", totalPaise: 500_000 })).toBe("on-request");
  });
});

it("suits the numbers of guests it can be booked for", () => {
  const between = { guests: 300, minGuests: 200, maxGuests: 400, changeable: ["guests" as const] };
  expect([199, 200, 400, 401].map((n) => suitsGuests(between, n))).toEqual([false, true, true, false]);
  const fixed = { ...between, changeable: [] };
  expect([100, 300, 301].map((n) => suitsGuests(fixed, n))).toEqual([true, true, false]);
  expect(suitsGuests({ ...between, minGuests: null, maxGuests: null }, 5000)).toBe(true);
});

it("combines filters, and a package for every occasion fits each of them", () => {
  const wedding = { id: "w", slug: "wedding", name: { en: "Wedding", bn: "বিয়ে" } } as PublicPackage["eventTypes"][number];
  expect(matches(pkg(), { ...none, event: "birthday" })).toBe(true);
  expect(matches(pkg({ eventTypes: [wedding] }), { ...none, event: "birthday" })).toBe(false);
  expect(matches(pkg({ eventTypes: [wedding] }), { event: "wedding", category: "classic", guests: 250, budget: "1-3l" })).toBe(true);
  expect(matches(pkg(), { ...none, category: "luxury" })).toBe(false);
  expect(matches(pkg(), { ...none, budget: "on-request" })).toBe(false);
});

it("reads the address and ignores what it does not know", () => {
  expect(readFilter({ event: "wedding", category: "premium", guests: "৩০০", budget: "1-3l" })).toEqual({
    event: "wedding",
    category: "premium",
    guests: 300,
    budget: "1-3l",
  });
  expect(readFilter({ event: ["a", "b"], category: "golden", guests: "many", budget: "free" })).toEqual(none);
});
