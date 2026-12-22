import { describe, expect, it } from "vitest";
import { diffChanges, REDACTED } from "./audit";

describe("diffChanges (ENT-16)", () => {
  it("returns only changed fields", () => {
    const changes = diffChanges(
      { name: "Fuchka", ratePaise: 5_000, active: true, updatedAt: new Date(1), version: 1 },
      { name: "Fuchka", ratePaise: 5_500, active: true, updatedAt: new Date(2), version: 2 },
    );
    expect(changes).toEqual([{ field: "ratePaise", from: 5_000, to: 5_500 }]);
  });

  it("compares nested objects leaf by leaf and arrays as a whole", () => {
    const changes = diffChanges(
      { tax: { enabled: false, rateBp: 500 }, tags: ["a", "b"] },
      { tax: { enabled: true, rateBp: 500 }, tags: ["a", "b", "c"] },
    );
    expect(changes).toEqual([
      { field: "tags", from: ["a", "b"], to: ["a", "b", "c"] },
      { field: "tax.enabled", from: false, to: true },
    ]);
  });

  it("records added and removed fields as null on the missing side", () => {
    expect(diffChanges({ a: 1 }, { b: 2 })).toEqual([
      { field: "a", from: 1, to: null },
      { field: "b", from: null, to: 2 },
    ]);
    expect(diffChanges(null, { a: 1 })).toEqual([{ field: "a", from: null, to: 1 }]);
  });

  it("redacts secrets", () => {
    expect(diffChanges({ password: "old" }, { password: "new" })).toEqual([
      { field: "password", from: REDACTED, to: REDACTED },
    ]);
    expect(diffChanges({ smtp: { apiKey: "x" } }, { smtp: { apiKey: "y" } })).toEqual([
      { field: "smtp.apiKey", from: REDACTED, to: REDACTED },
    ]);
  });

  it("treats equal dates and ObjectId-like values as unchanged", () => {
    const id = { toHexString: () => "65a1b2c3d4e5f60718293a4b" };
    const id2 = { toHexString: () => "65a1b2c3d4e5f60718293a4b" };
    expect(diffChanges({ at: new Date(5), ref: id }, { at: new Date(5), ref: id2 })).toEqual([]);
  });

  it("can limit to chosen fields", () => {
    expect(diffChanges({ a: 1, b: 1 }, { a: 2, b: 2 }, { fields: ["b"] })).toEqual([
      { field: "b", from: 1, to: 2 },
    ]);
  });
});
