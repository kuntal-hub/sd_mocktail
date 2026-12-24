import { describe, expect, it } from "vitest";
import bn from "../../messages/bn/notifications.json";
import en from "../../messages/en/notifications.json";
import { fillTemplate, isNotificationType, NOTIFICATION_TYPES, unknownPlaceholders } from "./notifications";

describe("notification texts", () => {
  it("has a title and a text for every type in both languages, using only known words", () => {
    for (const type of NOTIFICATION_TYPES) {
      for (const texts of [en.types, bn.types]) {
        expect(texts[type].title.length, type).toBeGreaterThan(3);
        expect(texts[type].body.length, type).toBeGreaterThan(3);
        expect(unknownPlaceholders(texts[type].title + texts[type].body, type), type).toEqual([]);
      }
    }
  });

  it("fills in values once and leaves no placeholder behind", () => {
    expect(fillTemplate("{name} joined. {gone}", { name: "Ananya {business}" })).toBe("Ananya {business} joined. ");
  });

  it("reports words the notification does not have", () => {
    expect(unknownPlaceholders("{business}: {price}", "vendorApproved")).toEqual(["price"]);
  });

  it("does not take inherited names for types", () => {
    expect(isNotificationType("toString")).toBe(false);
    expect(isNotificationType("newVendor")).toBe(true);
  });
});
