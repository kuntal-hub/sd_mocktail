import { describe, expect, it } from "vitest";
import { canEnterArea, hasPermission, homeAreaFor, PERMISSIONS, ROLES } from "./permissions";

describe("permission map (ENT-02)", () => {
  it("keeps customers and vendors to their own records", () => {
    for (const p of PERMISSIONS) {
      if (hasPermission("customer", p) || hasPermission("vendor", p)) {
        expect(p).toContain(".own.");
      }
    }
  });

  it("never gives customers or vendors finance, partner, pricing or admin rights", () => {
    for (const role of ["customer", "vendor"] as const) {
      for (const p of ["admin.access", "finance.read", "partner.manage", "pricing.manage"] as const) {
        expect(hasPermission(role, p)).toBe(false);
      }
    }
  });

  it("gives the owner every business permission but not the own-record ones", () => {
    expect(hasPermission("owner", "admin.access")).toBe(true);
    expect(hasPermission("owner", "payment.void")).toBe(true);
    expect(hasPermission("owner", "event.own.manage")).toBe(false);
  });

  it("maps each role to exactly one area", () => {
    for (const role of ROLES) {
      const home = homeAreaFor(role);
      expect(canEnterArea(role, home)).toBe(true);
      const others = (["account", "vendor", "admin"] as const).filter((a) => a !== home);
      for (const area of others) expect(canEnterArea(role, area)).toBe(false);
    }
  });
});
